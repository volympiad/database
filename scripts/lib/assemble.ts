/**
 * The rules that turn the legacy rows into the fixture: which rows are problems, which rows are
 * the same problem, where each problem appears and what of the hierarchy is kept. Pure: rows in,
 * tables out. Reading and writing files is `build-fixture.ts`.
 */
import type {
	FixtureAppearance,
	FixtureAsset,
	FixtureCompetition,
	FixtureContest,
	FixtureData,
	FixtureProblem
} from '../../src/lib/server/backends/fixture-format.ts';
import { FIXTURE_VERSION } from '../../src/lib/server/backends/fixture-format.ts';
import type { Answer, Id, Organisation } from '../../src/lib/vodb-model.ts';
import { convertAnswer } from './answers.ts';
import { createConversionLog, type AssetSource, type ConversionLog } from './conversion-log.ts';
import { statementDefect, type StatementDefect } from './defects.ts';
import type { LegacyExport, LegacyProblem } from './legacy.ts';
import { convertStatement, type Conversion } from './sanitise.ts';
import { TOPICS, topicsOfTag } from './topics.ts';

// Lookups by a slug from the export are Maps: on a plain object a slug such as `constructor`
// would find a property of Object.prototype.

/** What the legacy export does not say about its two organisations, by legacy slug. */
const ORGANISATIONS = new Map<string, { country: string | null; url: string; shortName: string }>([
	['MAA', { country: 'US', url: 'https://maa.org', shortName: 'MAA' }],
	['IMO', { country: null, url: 'https://www.imo-official.org', shortName: 'IMO' }]
]);

/** Legacy collection slug to the slug used in URLs. */
const COMPETITION_SLUGS = new Map([
	['AMC8', 'amc8'],
	['AMC10', 'amc10'],
	['AMC12', 'amc12'],
	['AIME', 'aime'],
	['IMO', 'imo']
]);

/** Problems per paper, by competition slug; anything numbered beyond this is wiki vandalism. */
const PAPER_LENGTH = new Map([
	['amc8', 25],
	['amc10', 25],
	['amc12', 25],
	['aime', 15]
]);

/** Competitions whose year people say first: "2018 AMC 10A". */
const YEAR_FIRST = new Set(['amc8', 'amc10', 'amc12', 'aime']);

/** Competitions whose papers of one sitting share problems. */
const CROSS_LISTED = new Set(['amc10', 'amc12']);

/**
 * Two rows are compared as twins only when their text is longer than this. Shorter texts (a
 * stub, a lone figure) can coincide without being the same problem.
 */
const MIN_TWIN_LENGTH = 40;

/** The year of a legacy source slug. Strict: `Number` would read '' as 0 and '1e3' as 1000. */
const YEAR = /^\d{4}$/;

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** What identifies a build. Stored in the fixture; not derived from the rows. */
export interface BuildStamp {
	builtAt: string;
	builder: string;
}

export interface Assembly {
	fixture: FixtureData;
	/** Source of every figure of a stored statement, by asset id in ascending order. */
	assetSources: Record<string, AssetSource>;
	report: {
		/** Legacy slugs of the rows listed without their text, by reason. */
		defects: Record<StatementDefect, string[]>;
		katexErrors: number;
		katexErrorSamples: string[];
	};
}

/** The title of a paper, or of an edition (`paper` null), as `vodb.source_title()` of the schema builds it. */
function titleOf(
	{ slug, shortName }: FixtureCompetition,
	edition: string,
	paper: string | null
): string {
	if (!YEAR_FIRST.has(slug)) return [shortName, edition, paper].filter(Boolean).join(' ');
	const isOneWord = /\d$/.test(shortName) && /^[A-Z]$/.test(paper ?? '');
	return [edition, isOneWord ? shortName + paper : [shortName, paper]]
		.flat()
		.filter(Boolean)
		.join(' ');
}

/** A paper with what it belongs to. */
interface Paper {
	contest: FixtureContest;
	competition: FixtureCompetition;
	organisation: Organisation;
}

interface Hierarchy {
	organisations: Organisation[];
	competitions: FixtureCompetition[];
	/** By the id of the legacy source. A source whose collection is not exported has no paper. */
	papers: Map<string, Paper>;
}

function hierarchyOf(legacy: LegacyExport): Hierarchy {
	const organisations = new Map<string, Organisation>();
	for (const row of legacy.organisations) {
		const known = ORGANISATIONS.get(row.slug);
		organisations.set(row.id, {
			id: row.id,
			slug: row.slug.toLowerCase(),
			name: row.title,
			shortName: known?.shortName ?? row.common_title,
			country: known?.country ?? null,
			url: known?.url ?? null
		});
	}

	const competitions = new Map<string, Omit<Paper, 'contest'>>();
	for (const row of legacy.collections) {
		const organisation = organisations.get(row.organization);
		if (!organisation) {
			throw new Error(
				`vodb_collections row ${row.id} (${row.slug}): organisation ${row.organization} is not in vodb_organizations`
			);
		}
		competitions.set(row.id, {
			competition: {
				id: row.id,
				slug: COMPETITION_SLUGS.get(row.slug) ?? row.slug.toLowerCase(),
				organisationId: row.organization,
				name: row.title,
				shortName: row.common_title,
				aliases: []
			},
			organisation
		});
	}

	const papers = new Map<string, Paper>();
	for (const row of legacy.sources) {
		const owner = competitions.get(row.collection);
		if (!owner) continue;
		const { competition } = owner;
		// legacy slug: {COLLECTION}-{YEAR}[-{PAPER}], paper like "A", "II", "FallB"
		const [, yearText, paperText] = row.slug.split('-');
		if (!YEAR.test(yearText ?? '')) {
			throw new Error(
				`vodb_sources row ${row.id}: slug "${row.slug}" names no year; expected {COLLECTION}-{YEAR}[-{PAPER}]`
			);
		}
		const year = Number(yearText);
		const [, season = null, part = null] = /^(Fall)?(.+)$/.exec(paperText ?? '') ?? [];
		const edition = [yearText, season].filter(Boolean).join(' ');
		const paper = [season, part].filter(Boolean).join(' ') || null;
		papers.set(row.id, {
			...owner,
			contest: {
				id: row.id,
				slug: [
					competition.slug,
					year,
					...(paper ? [paper.toLowerCase().replace(/\s+/g, '-')] : [])
				].join('-'),
				competitionId: competition.id,
				year,
				paper,
				name: titleOf(competition, edition, part),
				editionTitle: titleOf(competition, edition, null),
				date: null // every legacy date is a YYYY-01-01 placeholder
			}
		});
	}

	return {
		organisations: [...organisations.values()],
		competitions: [...competitions.values()].map((owner) => owner.competition),
		papers
	};
}

/** A legacy row that is a problem of a paper, converted. */
interface Draft {
	row: LegacyProblem;
	paper: Paper;
	ordinal: number;
	conversion: Conversion | null;
	answer: Answer | null;
}

function answerOf(row: LegacyProblem): Answer | null {
	try {
		return convertAnswer(row.answer);
	} catch (cause) {
		const reason = cause instanceof Error ? cause.message : String(cause);
		throw new Error(`vodb_problems_new row ${row.slug}: ${reason}`, { cause });
	}
}

/**
 * The rows that are problems. Dropped: a row of a paper that is not exported, and a row whose
 * number is not one the paper has.
 */
function draftsOf(
	rows: LegacyProblem[],
	papers: Map<string, Paper>,
	log: ConversionLog
): { drafts: Draft[]; dropped: number } {
	const drafts: Draft[] = [];
	let dropped = 0;
	for (const row of rows) {
		const paper = papers.get(row.source);
		const ordinal = Number.parseInt(row.title, 10);
		const length = paper && PAPER_LENGTH.get(paper.competition.slug);
		if (
			!paper ||
			!Number.isInteger(ordinal) ||
			ordinal < 1 ||
			(length !== undefined && ordinal > length)
		) {
			dropped++;
			continue;
		}
		drafts.push({
			row,
			paper,
			ordinal,
			conversion: convertStatement(row.content, log),
			answer: answerOf(row)
		});
	}
	return { drafts, dropped };
}

/**
 * The drafts grouped into canonical problems, each with its primary appearance first.
 *
 * Rows are ONE problem when all of this holds: they sit in cross-listed competitions, in the
 * same year and paper, their texts are equal apart from white space, their keys accept the same
 * values, and no two of them are in the same competition. Every other row is a problem of its
 * own.
 */
function problemsOf(drafts: Draft[]): Draft[][] {
	const groups = new Map<string, Draft[]>();
	for (const draft of drafts) {
		const { conversion, paper, row } = draft;
		const comparable =
			CROSS_LISTED.has(paper.competition.slug) &&
			conversion !== null &&
			conversion.source.length > MIN_TWIN_LENGTH;
		const key = comparable
			? `${paper.contest.year}|${paper.contest.paper}|${conversion.source.replace(/\s+/g, '')}`
			: row.id;
		const group = groups.get(key);
		if (group) group.push(draft);
		else groups.set(key, [draft]);
	}

	return [...groups.values()].flatMap((group) => {
		const sameAnswer = group.every(
			(draft) =>
				JSON.stringify(draft.answer?.accepted) === JSON.stringify(group[0].answer?.accepted)
		);
		const repeatsCompetition =
			new Set(group.map((draft) => draft.paper.competition.id)).size < group.length;
		const units =
			group.length > 1 && sameAnswer && !repeatsCompetition ? [group] : group.map((d) => [d]);
		// the primary paper is the harder one, as vodb.elect_primary() of the v2 schema elects it
		return units.map((unit) =>
			unit.sort((a, b) => collator.compare(b.paper.competition.slug, a.paper.competition.slug))
		);
	});
}

/** Builds the tables of the fixture from the rows of the legacy export. */
export function assembleFixture(legacy: LegacyExport, stamp: BuildStamp): Assembly {
	const log = createConversionLog();
	const hierarchy = hierarchyOf(legacy);
	const { drafts, dropped } = draftsOf(legacy.problems, hierarchy.papers, log);

	const problems: FixtureProblem[] = [];
	const appearances: (FixtureAppearance & { contestId: Id; ordinal: number })[] = [];
	const assets = new Map<string, FixtureAsset>();
	const aliases = new Map<string, string>();
	let merged = 0;
	let linkOnly = 0;
	const defects: Record<StatementDefect, string[]> = {
		cross_reference: [],
		answer_in_statement: [],
		unrenderable_formula: []
	};

	for (const unit of problemsOf(drafts)) {
		const [primary] = unit;
		merged += unit.length - 1;
		const defect = primary.conversion && statementDefect(primary.conversion, primary.answer);
		if (defect) defects[defect].push(primary.row.slug);
		// a statement that must not be displayed is not stored either
		const conversion = defect ? null : primary.conversion;
		if (!conversion) linkOnly++;
		for (const asset of conversion?.assets ?? []) assets.set(asset.id, asset);
		const difficulty = primary.row.metadata?.difficulty ?? null;
		const rightsHolder = primary.paper.organisation.name;
		problems.push({
			id: primary.row.id,
			answerType: primary.answer?.type ?? null,
			// the export says of no problem that it needs a written argument
			requiresProof: false,
			difficulty: difficulty === null ? null : Math.round(difficulty * 10) / 10,
			topics: [...new Set(unit.flatMap((draft) => topicsOfTag(draft.row.metadata?.tags)))].sort(),
			provenance: {
				sourceName: 'AoPS Wiki',
				sourceUrl: primary.row.metadata?.source_href ?? null,
				retrievedAt: primary.row.created_at.slice(0, 10),
				rightsHolder,
				licences: [],
				attribution: `Problem © ${rightsHolder}. Text as transcribed on the AoPS Wiki.`,
				displayPolicy: conversion ? 'full' : 'link_only'
			},
			statements: [
				{ language: 'en', source: conversion?.source ?? '', html: conversion?.html ?? '' }
			],
			answer: primary.answer
		});
		unit.forEach((draft, index) => {
			aliases.set(draft.row.slug, primary.row.id);
			appearances.push({
				problemId: primary.row.id,
				competitionId: draft.paper.contest.competitionId,
				contestId: draft.paper.contest.id,
				label: String(draft.ordinal),
				printedLabel: null,
				ordinal: draft.ordinal,
				primary: index === 0,
				sourceUrl: draft.row.metadata?.source_href ?? null
			});
		});
	}

	// keep only the hierarchy that has problems under it
	const usedContests = new Set(appearances.map((appearance) => appearance.contestId));
	const contests = [...hierarchy.papers.values()]
		.map((paper) => paper.contest)
		.filter((contest) => usedContests.has(contest.id))
		.sort((a, b) => collator.compare(a.slug, b.slug));
	const usedCompetitions = new Set(contests.map((contest) => contest.competitionId));
	const competitions = hierarchy.competitions
		.filter((competition) => usedCompetitions.has(competition.id))
		.sort((a, b) => collator.compare(a.shortName, b.shortName));
	const usedOrganisations = new Set(competitions.map((competition) => competition.organisationId));
	const organisations = hierarchy.organisations
		.filter((organisation) => usedOrganisations.has(organisation.id))
		.sort((a, b) => collator.compare(a.name, b.name));

	problems.sort((a, b) => a.id.localeCompare(b.id));
	appearances.sort(
		(a, b) =>
			a.contestId.localeCompare(b.contestId) ||
			a.ordinal - b.ordinal ||
			a.problemId.localeCompare(b.problemId)
	);

	const fixture: FixtureData = {
		version: FIXTURE_VERSION,
		meta: {
			builtAt: stamp.builtAt,
			builder: stamp.builder,
			source: 'legacy export of public.vodb_* (vodb_problems_new)',
			counts: {
				legacyRows: legacy.problems.length,
				droppedRows: dropped,
				problems: problems.length,
				appearances: appearances.length,
				mergedCrossListings: merged,
				linkOnly,
				linkOnlyCrossReference: defects.cross_reference.length,
				linkOnlyAnswerInStatement: defects.answer_in_statement.length,
				linkOnlyUnrenderable: defects.unrenderable_formula.length,
				contests: contests.length,
				competitions: competitions.length,
				organisations: organisations.length,
				assets: assets.size,
				formulas: log.formulas,
				katexErrors: log.katexErrors
			}
		},
		topics: TOPICS,
		organisations,
		competitions,
		contests,
		problems,
		appearances,
		assets: [...assets.values()].sort((a, b) => a.id.localeCompare(b.id)),
		aliases: Object.fromEntries(aliases)
	};

	return {
		fixture,
		assetSources: Object.fromEntries(
			[...log.assetSources]
				.filter(([id]) => assets.has(id))
				.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
		),
		report: { defects, katexErrors: log.katexErrors, katexErrorSamples: log.katexErrorSamples }
	};
}
