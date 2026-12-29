/**
 * Fixture backend: the whole database in memory, loaded from the JSON written by
 * `npm run fixture`. It implements exactly the semantics the Postgres backend
 * provides (filters, sort orders, keyset cursors, display policy), so pages and tests written
 * against it keep working when the backend is swapped.
 *
 * This file holds the projections and the queries. The joined tables are `fixture-index.ts`,
 * the numbers about the whole database are `fixture-aggregates.ts`, paging is `keyset.ts`, what a
 * query finds is `fixture-found.ts`.
 */
import { existsSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { answerTypeOf } from '../../catalogue/answer-types.ts';
import { defaultSort } from '../../search-params.ts';
import {
	SITE_LANGUAGE,
	type Answer,
	type Appearance,
	type AssetFile,
	type Competition,
	type CompetitionSummary,
	type ContestSummary,
	type Id,
	type LanguageCode,
	type Page,
	type PageRequest,
	type ProblemDetail,
	type ProblemFilters,
	type ProblemSummary,
	type Provenance,
	type SortKey,
	type StatementSource
} from '../../vodb-model.ts';
import { WELL_KNOWN_COMPETITIONS } from '../../well-known.ts';
import { closeUp, tieFormulas } from '../formulas.ts';
import { resolveFigures } from '../statement.ts';
import type { VodbBackend } from '../vodb.ts';
import {
	editionsOf,
	inYears,
	neighbours,
	sameYear,
	newestYear,
	normaliseSlug,
	sortGroups,
	tellPapers,
	yearsAround
} from './browse-order.ts';
import { createDirectory } from './directory.ts';
import { chooseFeatured } from './featured.ts';
import { facetsOf, featuredCandidatesOf, sourcesOf, statsOf } from './fixture-aggregates.ts';
import {
	FIXTURE_VERSION,
	type FixtureAsset,
	type FixtureCompetition,
	type FixtureContest,
	type FixtureData,
	type FixtureProblem,
	type FixtureStatement
} from './fixture-format.ts';
import { findRows, type FoundRows } from './fixture-found.ts';
import {
	buildIndex,
	showsStatement,
	titleOf,
	askedTypeOf,
	usualStatement,
	type Orders,
	type Row,
	type ServedProblem
} from './fixture-index.ts';
import { paginate } from './keyset.ts';
import { libraryQuery } from './library-query.ts';

interface FixtureOptions {
	/** The rendered figures: their directory, and the file names (`{assetId}.svg`) it holds. */
	assets?: { dir: string; files: Set<string> };
}

/** The statement in the language asked for, else the usual one. */
const statementOf = (problem: FixtureProblem, language?: LanguageCode): FixtureStatement =>
	problem.statements.find((statement) => statement.language === language) ??
	usualStatement(problem);

function provenanceOf({ provenance }: ServedProblem): Provenance {
	const { attribution, sourceName, sourceUrl, retrievedAt, rightsHolder } = provenance;
	const { licences, displayPolicy } = provenance;
	const origin = { sourceName, sourceHome: null, sourceUrl, retrievedAt, rightsHolder };
	const credit = attribution.includes(sourceName)
		? attribution
		: `${attribution} Text from ${sourceName}.`;
	return { ...origin, credit, licences, displayPolicy };
}

/** Added to a position: more than there are rows. */
const BEHIND_ALL = 1e9;

/** A problem of a list, at one of its places. */
interface Match {
	row: Row;
	appearance: Appearance;
	orders: Orders;
	language: LanguageCode | undefined;
	relevance: number;
}

const isWellKnown = ({ competition, label }: Appearance) =>
	label !== null && WELL_KNOWN_COMPETITIONS.includes(competition.slug);

/**
 * Where a match stands in a sort order. Every key ends in a position, `orders`, so no two share one. For
 * `lastYear` see `newestYear`.
 */
function sortKey(
	sort: SortKey,
	{ row, appearance, orders: [newest, oldest], relevance }: Match,
	lastYear: number | null
): number[] {
	const { contest, label } = appearance;
	const isAhead = Number((contest?.year ?? 0) > (lastYear ?? Infinity));
	const { difficulty } = row.problem;
	const unrated = difficulty === null ? 1 : 0;
	switch (sort) {
		case 'known': {
			const isUnread = Number(
				!row.problem.statements.some(
					(statement) =>
						statement.language === SITE_LANGUAGE && showsStatement(row.problem, statement)
				)
			);
			const isObscure = Number(!isWellKnown(appearance));
			const year = -(contest?.year ?? 0);
			return [isUnread, isObscure, isAhead, year, Number(label === null), newest];
		}
		case 'newest':
			return [newest + isAhead * BEHIND_ALL];
		case 'oldest':
			return [oldest];
		case 'easiest':
			return [unrated, difficulty ?? 0, newest];
		case 'hardest':
			return [unrated, -(difficulty ?? 0), newest];
		case 'relevance':
			return [-relevance, newest];
	}
}

const PLACEHOLDER_SIZE = { width: 320, height: 120 };

function placeholderSvg(asset: FixtureAsset): string {
	const { width, height } = PLACEHOLDER_SIZE;
	const label = asset.kind === 'asymptote' ? 'Diagram not rendered yet' : 'Image not hosted yet';
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}">` +
		`<rect x="1" y="1" width="318" height="118" rx="8" fill="none" stroke="#94a3b8" stroke-dasharray="6 5"/>` +
		`<text x="160" y="56" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#64748b">${label}</text>` +
		`<text x="160" y="78" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" fill="#94a3b8">see the source link below</text>` +
		`</svg>`
	);
}

/**
 * A backend over the tables of a fixture file. Throws when the file is of another version or
 * its tables do not agree with each other.
 */
export function createFixtureBackend(data: FixtureData, options: FixtureOptions = {}): VodbBackend {
	if (data.version !== FIXTURE_VERSION) {
		throw new Error(
			`Fixture is version ${data.version}, this build reads version ${FIXTURE_VERSION}. Run "npm run fixture".`
		);
	}
	const index = buildIndex(data);
	const { rows } = index;

	// ── projections
	function typeset({ html, language }: FixtureStatement): string {
		return resolveFigures(tieFormulas(closeUp(html, language)), (id) => {
			const asset = index.assetById.get(id);
			if (!asset) return null;
			const { alt, kind, size = PLACEHOLDER_SIZE } = asset;
			return { url: `/assets/${id}.svg`, alt, kind, ...size };
		});
	}

	// Field by field on purpose: a `FixtureProblem` is never spread into a response, which is
	// what keeps `answer` out of every list and detail.
	function summary(row: Row, appearance: Appearance, language?: LanguageCode): ProblemSummary {
		const { problem } = row;
		const statement = statementOf(problem, language);
		return {
			id: problem.id,
			slug: row.appearances[0].slug,
			appearance,
			title: titleOf(appearance),
			answerType: askedTypeOf(problem),
			difficulty: problem.difficulty,
			subjects: row.subjects.map(({ slug, name }) => ({ slug, name })),
			topics: row.topics,
			languages: problem.statements.map((entry) => entry.language),
			displayPolicy: problem.provenance.displayPolicy,
			statementLanguage: statement.language,
			isDefaultText: statement === usualStatement(problem),
			statementHtml: showsStatement(problem, statement) ? typeset(statement) : null,
			attribution: problem.provenance.attribution
		};
	}

	const hasAnswer = ({ problem }: Row): boolean =>
		problem.answer !== null && askedTypeOf(problem) !== 'proof';

	/** The papers of a competition as lists show them. */
	function contestSummaries(competitionId: Id): ContestSummary[] {
		return tellPapers(
			contestsOf(competitionId).map((contest) => {
				const entries = index.paperBySlug.get(contest.slug) ?? [];
				const hasNumbers = entries.some(({ appearance }) => appearance.label !== null);
				const fullCount = contest.fullCount ?? null;
				return { ...contest, problemCount: entries.length, fullCount, hasNumbers };
			})
		);
	}

	/** The problems of a competition, those whose paper is not known included. */
	const problemsOf = ({ slug }: Competition): Row[] =>
		rows.filter((row) => row.appearances.some(({ competition }) => competition.slug === slug));

	function competitionSummary(competition: FixtureCompetition): CompetitionSummary {
		const contests = contestsOf(competition.id);
		const years = contests.flatMap((contest) => contest.year ?? []);
		return {
			...competition,
			contestCount: contests.length,
			problemCount: problemsOf(competition).length,
			firstYear: years.length ? Math.min(...years) : null,
			lastYear: years.length ? Math.max(...years) : null
		};
	}

	/** The papers of a competition that hold a problem. */
	function contestsOf(competitionId: Id): Omit<FixtureContest, 'editionTitle'>[] {
		return data.contests
			.filter(
				(contest) => contest.competitionId === competitionId && index.paperBySlug.has(contest.slug)
			)
			.map(({ editionTitle: _, ...contest }) => contest);
	}

	// ── search
	const facets = facetsOf(data, index);
	const always = (name: string) => ({ name, yearFrom: null, yearTo: null });
	const directory = createDirectory({
		competitions: data.competitions.flatMap((competition) => {
			const { slug, name, shortName, aliases } = competition;
			const { problemCount } = competitionSummary(competition);
			const names = [slug, name, shortName, ...aliases].map(always);
			return problemCount > 0 ? { slug, name, shortName, names, partNames: [], problemCount } : [];
		}),
		papers: data.competitions.flatMap(({ id, slug: competition }) =>
			contestSummaries(id).map(({ slug, name, year, paper, isPaper, problemCount, fullCount }) => {
				const size = { isPaper, problemCount, fullCount };
				const names = [`${year ?? ''} ${paper ?? ''}`, slug.slice(competition.length)];
				const { editionTitle } = index.contestBySlug.get(slug)!;
				return { slug, competition, title: name, editionTitle, year, names, ...size };
			})
		),
		topics: facets.topics,
		mathematics: data.topics.map(({ name }) => name)
	});

	/** What the query finds in all rows; `null` without one. */
	function foundBy(filters: ProblemFilters): FoundRows | null {
		const { q, competitions, language = null, yearFrom = null, yearTo = null } = filters;
		if (q === undefined) return null;
		const query = libraryQuery(q, directory.findPlaces(q, competitions), {
			readable: [SITE_LANGUAGE],
			known: WELL_KNOWN_COMPETITIONS,
			language,
			yearFrom,
			yearTo
		});
		return findRows(rows, index, query);
	}

	async function searchProblems(
		filters: ProblemFilters,
		page: PageRequest = {}
	): Promise<Page<ProblemSummary>> {
		const found = foundBy(filters);
		const competitions = filters.competitions?.length ? new Set(filters.competitions) : null;
		const topics = filters.topics?.length ? filters.topics : null;
		const hasTopics = (row: Row, slugs: string[]) =>
			filters.everyTopic
				? slugs.every((slug) => row.topicClosure.has(slug))
				: slugs.some((slug) => row.topicClosure.has(slug));
		const kinds = filters.answerTypes?.length ? new Set(filters.answerTypes) : null;
		const { yearFrom, yearTo, difficultyMin, difficultyMax, language } = filters;
		const isPlaced = competitions !== null || yearFrom !== undefined || yearTo !== undefined;
		const sort: SortKey = filters.sort ?? defaultSort(filters);
		const lastYear = newestYear(filters);

		/** Competition and years must hold for the SAME place: a problem is listed under it, with its number there. */
		function placeIn({ appearances }: Row, named: Appearance | null): Appearance | undefined {
			const allowed = appearances.filter(
				({ competition, contest }) =>
					(competitions === null || competitions.has(competition.slug)) &&
					inYears(contest?.year ?? null, filters)
			);
			if (named && allowed.includes(named)) return named;
			return (sort === 'known' ? allowed.find(isWellKnown) : undefined) ?? allowed[0];
		}

		const matches: (Match & { key: number[] })[] = [];
		for (const row of found?.rows.keys() ?? rows) {
			const how = found?.rows.get(row) ?? { relevance: 0, language: null, place: null };
			const appearance = placeIn(row, how.place);
			if (!appearance) continue;
			if (topics && !hasTopics(row, topics)) continue;
			const kind = answerTypeOf(askedTypeOf(row.problem))?.kind;
			if (kinds && !(kind && kinds.has(kind))) continue;
			if (difficultyMin !== undefined || difficultyMax !== undefined) {
				const value = row.problem.difficulty;
				if (value === null) continue;
				if (difficultyMin !== undefined && value < difficultyMin) continue;
				if (difficultyMax !== undefined && value > difficultyMax) continue;
			}
			if (language && row.texts.every((text) => text.language !== language)) continue;
			const isAtPlace = isPlaced || (sort === 'known' && isWellKnown(appearance));
			const match = {
				row,
				appearance,
				orders: isAtPlace ? index.placeOrders.get(appearance)! : row.orders,
				language: how.language ?? language,
				relevance: how.relevance
			};
			matches.push({ ...match, key: sortKey(sort, match, lastYear) });
		}

		const result = paginate(matches, sort, page);
		return {
			...result,
			isClosest: matches.length > 0 && found !== null && found.isClosest,
			items: result.items.map((match) => summary(match.row, match.appearance, match.language))
		};
	}

	// ── single records
	async function getProblem(
		slug: string,
		options: { language?: LanguageCode } = {}
	): Promise<ProblemDetail | null> {
		const found = index.entryBySlug.get(normaliseSlug(slug));
		if (!found) return null;
		const { row, appearance } = found;
		const paper = (appearance.contest && index.paperBySlug.get(appearance.contest.slug)) ?? [];
		const at = paper.findIndex((entry) => entry.appearance === appearance);
		const neighbour = (position: number) => {
			const entry = paper[position];
			return entry ? { slug: entry.appearance.slug, label: entry.appearance.label } : null;
		};
		return {
			...summary(row, appearance, options.language),
			appearances: row.appearances,
			provenance: provenanceOf(row.problem),
			originalLanguage: row.problem.statements[0].language,
			hasAnswer: hasAnswer(row),
			solutionLink: null,
			previous: at > 0 ? neighbour(at - 1) : null,
			next: at >= 0 ? neighbour(at + 1) : null
		};
	}

	async function getContest(slug: string, { language }: { language?: LanguageCode } = {}) {
		const found = index.contestBySlug.get(normaliseSlug(slug));
		const entries = found && index.paperBySlug.get(found.slug);
		if (!found || !entries) return null; // unknown, or a paper of which nothing is held
		const competition = index.competitionOf(found);
		const contests = contestSummaries(competition.id);
		const contest = contests.find((other) => other.slug === found.slug)!;
		return {
			...contest,
			competition,
			organisation: index.organisationOf(competition),
			entries: entries.map(({ appearance, row }) => ({
				label: appearance.label,
				ordinal: appearance.ordinal,
				problem: summary(row, appearance, language),
				hasAnswer: hasAnswer(row)
			})),
			...neighbours(contests, contest.slug),
			sameYear: sameYear(contests, contest.slug),
			...yearsAround(contests, contest.slug),
			// the file says nothing of the time a paper takes
			time: null,
			days: []
		};
	}

	async function getCompetition(slug: string) {
		const competition = index.competitionBySlug.get(normaliseSlug(slug));
		if (!competition) return null;
		if (problemsOf(competition).length === 0) return null;
		return {
			...competitionSummary(competition),
			organisation: index.organisationOf(competition),
			editions: editionsOf(contestSummaries(competition.id))
		};
	}

	// ── aggregates: the same for every request
	const competitionGroups = sortGroups(
		[null, ...data.organisations]
			.map((organisation) => ({
				organisation,
				country: organisation?.country ?? null,
				competitions: data.competitions
					.filter((competition) => competition.organisationId === (organisation?.id ?? null))
					.map(competitionSummary)
					.filter((competition) => competition.problemCount > 0)
			}))
			.filter((group) => group.competitions.length > 0)
	);
	const stats = statsOf(rows);
	const sources = sourcesOf(rows);
	const candidates = featuredCandidatesOf(rows);

	async function listFeatured(day: string): Promise<ProblemSummary[]> {
		return chooseFeatured(candidates, day).flatMap((id) => {
			const row = index.rowById.get(id);
			return row ? summary(row, row.appearances[0]) : [];
		});
	}

	async function revealAnswer(problemId: Id): Promise<Answer | null> {
		return index.rowById.get(problemId)?.problem.answer ?? null;
	}

	async function getSource(slug: string, language: LanguageCode): Promise<StatementSource | null> {
		const problem = index.entryBySlug.get(normaliseSlug(slug))?.row.problem;
		const statement = problem?.statements.find((entry) => entry.language === language);
		if (!problem || !statement || !showsStatement(problem, statement)) return null;
		// the options are part of the text
		return { body: statement.source, options: [] };
	}

	async function readAsset(file: string): Promise<AssetFile | null> {
		// the name is matched whole and looked up, never joined to a path as it came
		const match = file.match(/^([A-Za-z0-9_-]+)\.svg$/);
		const asset = match && index.assetById.get(match[1]);
		if (!asset) return null;
		const contentType = 'image/svg+xml';
		if (options.assets?.files.has(file)) {
			return { contentType, body: await readFile(join(options.assets.dir, file)) };
		}
		return { contentType, body: new TextEncoder().encode(placeholderSvg(asset)) };
	}

	return {
		searchProblems,
		understand: async (filters) => directory.understand(filters),
		listOffers: async (asked) => directory.offers(asked),
		correctSpelling: async (query) => directory.correct(query),
		suggest: async (typed, filters) => directory.suggest(typed, filters),
		getProblem,
		getSource,
		getContest,
		getCompetition,
		listCompetitions: async () => competitionGroups,
		listFeatured,
		listFacets: async () => facets,
		getStats: async () => stats,
		listSources: async () => sources,
		revealAnswer,
		readAsset
	};
}

const reasonOf = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));

/**
 * Reads `{dir}/vodb.json` and the rendered figures next to it. Every failure names the file:
 * the message ends up in the server log, as the only account of why the site has no data.
 */
export async function loadFixtureBackend(dir: string): Promise<VodbBackend> {
	const root = resolve(dir);
	const file = join(root, 'vodb.json');
	let text: string;
	try {
		text = await readFile(file, 'utf8');
	} catch (cause) {
		if (cause instanceof Error && 'code' in cause && cause.code === 'ENOENT') {
			throw new Error(
				`No fixture at ${file}. Build it with "npm run fixture" (see README.md), or point VODB_FIXTURE_DIR at one.`,
				{ cause }
			);
		}
		throw new Error(`Cannot read the fixture at ${file}: ${reasonOf(cause)}`, { cause });
	}
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch (cause) {
		throw new Error(`The fixture at ${file} is not JSON: ${reasonOf(cause)}`, { cause });
	}
	// Only the envelope is checked here. The tables are our own builder's output: their shape is
	// what the version number vouches for, and their references are checked by the index.
	if (typeof data !== 'object' || data === null || !('version' in data)) {
		throw new Error(`The fixture at ${file} is not a fixture: it has no version.`);
	}
	const assetDir = join(root, 'assets');
	const files = new Set(existsSync(assetDir) ? readdirSync(assetDir) : []);
	try {
		return createFixtureBackend(data as FixtureData, { assets: { dir: assetDir, files } });
	} catch (cause) {
		throw new Error(`The fixture at ${file} cannot be used: ${reasonOf(cause)}`, { cause });
	}
}
