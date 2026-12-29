/**
 * What the fixture backend answers from: the tables of the file, joined and ordered once.
 *
 * The file is a trust boundary. Building the index checks that every reference in it resolves
 * and that no key occurs twice, and fails with an error that names the table and the key, so
 * that the queries can rely on both without checking again.
 */
import {
	SITE_LANGUAGE,
	type Appearance,
	type Competition,
	type Contest,
	type ContestRef,
	type Id,
	type Organisation,
	type ServedPolicy,
	type Topic
} from '../../vodb-model.ts';
import { askedType } from '../../catalogue/answer-types.ts';
import { collator, titleFrom } from './browse-order.ts';
import { searchedText, wordsIn, type SearchedText } from './fixture-found.ts';
import type {
	FixtureAppearance,
	FixtureAsset,
	FixtureCompetition,
	FixtureContest,
	FixtureData,
	FixtureProblem,
	FixtureProvenance,
	FixtureStatement
} from './fixture-format.ts';

/** A problem that is not `hidden`. */
export type ServedProblem = FixtureProblem & {
	provenance: FixtureProvenance & { displayPolicy: ServedPolicy };
};

const isServed = (problem: FixtureProblem): problem is ServedProblem =>
	problem.provenance.displayPolicy !== 'hidden';

/** A statement is shown only when the policy allows it AND there is text on file. */
export function showsStatement(problem: ServedProblem, statement: FixtureStatement): boolean {
	return problem.provenance.displayPolicy === 'full' && statement.html !== '';
}

/** What the problem asks for. */
export const askedTypeOf = ({ answerType, requiresProof }: FixtureProblem) =>
	askedType(answerType, requiresProof);

/** The text shown when no language is asked for: the one in the language of the site, else the original. */
export const usualStatement = ({ statements }: FixtureProblem): FixtureStatement =>
	statements.find(({ language, html }) => language === SITE_LANGUAGE && html !== '') ??
	statements[0];

/** A served problem with what the queries need of it. */
export interface Row {
	problem: ServedProblem;
	/** Primary first. Empty for a problem of no competition: such a row is not listed. */
	appearances: Appearance[];
	/** Where it stands in a list of everything, by its first place. */
	orders: Orders;
	/** The words of the names of every place of the problem, see `wordsIn`. */
	titles: string;
	/** Empty ones where the statement is not displayed: then it is not searched. */
	texts: SearchedText[];
	topics: Topic[];
	/** The subjects of the topics, each once. */
	subjects: Topic[];
	/** Topic slugs including ancestors. */
	topicClosure: Set<string>;
}

/** A problem at one of its places. */
export interface Entry {
	row: Row;
	appearance: Appearance;
}

export interface FixtureIndex {
	competitionBySlug: Map<string, FixtureCompetition>;
	contestBySlug: Map<string, FixtureContest>;
	assetById: Map<Id, FixtureAsset>;
	/** Every served problem, listed or not. */
	rowById: Map<Id, Row>;
	/** The served problems of at least one competition. */
	rows: Row[];
	/**
	 * By the slug of an appearance, and by the names that lead to the primary appearance: the id of
	 * a problem without a number there, and legacy slugs in lower case.
	 */
	entryBySlug: Map<string, Entry>;
	/** The entries of each paper by contest slug: in printed order, then those without a number. */
	paperBySlug: Map<string, Entry[]>;
	/** Where each place stands in a list of places: in a contest what has no number comes last in its year. */
	placeOrders: Map<Appearance, Orders>;
	organisationOf(competition: Competition): Organisation | null;
	competitionOf(contest: Contest): Competition;
}

/** Printed order within a paper, then the problems without a number as their source marks them. */
const byPlace = (a: Entry, b: Entry) =>
	Number(a.appearance.label === null) - Number(b.appearance.label === null) ||
	collator.compare(a.appearance.label ?? '', b.appearance.label ?? '') ||
	collator.compare(a.appearance.printedLabel ?? '', b.appearance.printedLabel ?? '') ||
	a.row.problem.id.localeCompare(b.row.problem.id);

/** The positions of a row in a list: newest first, and oldest first. */
export type Orders = [newest: number, oldest: number];

/**
 * The order of places: year first, then competition, paper, number. Undated editions come last, whichever
 * way the years run. `isLeftover` are the editions that are no papers and come after those of their year.
 */
function ordersOf(
	entries: Entry[],
	isLeftover: (slug: string) => boolean = () => false
): Map<Appearance, Orders> {
	const paperOrder = (a: Entry, b: Entry) => {
		const [first, second] = [a.appearance, b.appearance];
		return (
			collator.compare(first.competition.shortName, second.competition.shortName) ||
			Number(first.contest === null) - Number(second.contest === null) ||
			Number(isLeftover(first.contest?.slug ?? '')) -
				Number(isLeftover(second.contest?.slug ?? '')) ||
			collator.compare(first.contest?.paper ?? '', second.contest?.paper ?? '') ||
			byPlace(a, b)
		);
	};
	const orders = new Map<Appearance, Orders>(entries.map(({ appearance }) => [appearance, [0, 0]]));
	const yearOf = ({ appearance }: Entry) => appearance.contest?.year ?? null;
	entries
		.toSorted((a, b) => (yearOf(b) ?? 0) - (yearOf(a) ?? 0) || paperOrder(a, b))
		.forEach(({ appearance }, index) => (orders.get(appearance)![0] = index));
	entries
		.toSorted((a, b) => (yearOf(a) ?? 9999) - (yearOf(b) ?? 9999) || paperOrder(a, b))
		.forEach(({ appearance }, index) => (orders.get(appearance)![1] = index));
	return orders;
}

/** Name of a place, as deep as it is known: `2018 AMC 10A Problem 8`, `HMMT 2020 A3`, `IMO 1999`. */
function placeOf({ contest, competition, label }: Appearance): string {
	if (!contest) return competition.shortName;
	if (label === null) return contest.name;
	return `${contest.name} ${/^\d/.test(label) ? 'Problem ' : ''}${label}`;
}

export const titleOf = (appearance: Appearance) =>
	appearance.label === null
		? titleFrom(placeOf(appearance), appearance.printedLabel)
		: placeOf(appearance);

/** `rows` by key. A key that occurs twice is an error, never a silent overwrite. */
function indexBy<T>(rows: T[], key: (row: T) => string, what: string): Map<string, T> {
	const index = new Map<string, T>();
	for (const row of rows) {
		const value = key(row);
		if (index.has(value)) throw new Error(`Fixture is inconsistent: two ${what} "${value}".`);
		index.set(value, row);
	}
	return index;
}

/** The row a reference points at. A reference to nothing is an error that names both ends. */
function resolve<T>(index: Map<string, T>, key: string, what: string, from: string): T {
	const row = index.get(key);
	if (row === undefined) {
		throw new Error(
			`Fixture is inconsistent: ${from} refers to ${what} "${key}", which is missing.`
		);
	}
	return row;
}

export function buildIndex(data: FixtureData): FixtureIndex {
	const topicBySlug = indexBy(data.topics, (row) => row.slug, 'topics with the slug');
	const organisationById = indexBy(
		data.organisations,
		(row) => row.id,
		'organisations with the id'
	);
	const competitionById = indexBy(data.competitions, (row) => row.id, 'competitions with the id');
	const competitionBySlug = indexBy(
		data.competitions,
		(row) => row.slug,
		'competitions with the slug'
	);
	const contestById = indexBy(data.contests, (row) => row.id, 'contests with the id');
	const contestBySlug = indexBy(data.contests, (row) => row.slug, 'contests with the slug');
	const assetById = indexBy(data.assets, (row) => row.id, 'assets with the id');
	// hidden problems included: a reference to one is valid, it only leads nowhere
	const problemById = indexBy(data.problems, (row) => row.id, 'problems with the id');

	const organisationOf = (competition: Competition) =>
		competition.organisationId === null
			? null
			: resolve(
					organisationById,
					competition.organisationId,
					'organisation',
					`competition "${competition.id}"`
				);
	const competitionOf = (contest: Contest) =>
		resolve(competitionById, contest.competitionId, 'competition', `contest "${contest.id}"`);
	const topicOf = (slug: string, from: string) => resolve(topicBySlug, slug, 'topic', from);
	const subjectOf = (slug: string, from: string): Topic => {
		const topic = topicOf(slug, from);
		return topic.parent === null ? topic : subjectOf(topic.parent, from);
	};

	for (const topic of data.topics) {
		if (topic.parent !== null) topicOf(topic.parent, `topic "${topic.slug}"`);
	}

	const places = new Map<Id, Pick<Appearance, 'competition' | 'organisation'>>();
	for (const competition of data.competitions) {
		const organisation = organisationOf(competition);
		places.set(competition.id, {
			competition: { slug: competition.slug, shortName: competition.shortName },
			organisation: organisation && {
				slug: organisation.slug,
				shortName: organisation.shortName
			}
		});
	}
	for (const contest of data.contests) competitionOf(contest);

	/** The contest of an appearance, which has to be one of its competition. */
	function contestRefOf(record: FixtureAppearance, from: string): ContestRef | null {
		if (record.contestId === null) {
			if (record.label === null) return null;
			throw new Error(`Fixture is inconsistent: ${from} has a number and no contest.`);
		}
		const contest = resolve(contestById, record.contestId, 'contest', from);
		if (contest.competitionId !== record.competitionId) {
			throw new Error(
				`Fixture is inconsistent: ${from} is filed under competition "${record.competitionId}".`
			);
		}
		const { slug, name, year, paper } = contest;
		return { slug, name, year, paper };
	}

	function topicClosure(slugs: string[]): Set<string> {
		const closure = new Set<string>();
		for (let slug of slugs) {
			while (slug && !closure.has(slug)) {
				closure.add(slug);
				slug = topicBySlug.get(slug)?.parent ?? '';
			}
		}
		return closure;
	}

	const rowById = new Map<Id, Row>();
	for (const problem of data.problems) {
		const from = `problem "${problem.id}"`;
		const topics = problem.topics.map((slug) => topicOf(slug, from));
		if (!isServed(problem)) continue;
		// the queries read the first statement as the original
		if (problem.statements.length === 0) {
			throw new Error(`Fixture is inconsistent: ${from} has no statement.`);
		}
		rowById.set(problem.id, {
			problem,
			appearances: [],
			orders: [0, 0],
			titles: '',
			texts: problem.statements.map((statement, index) =>
				searchedText(
					problem.provenance.displayPolicy === 'full' ? statement : { ...statement, source: '' },
					index === 0
				)
			),
			topics,
			subjects: [...new Set(problem.topics.map((slug) => subjectOf(slug, from)))],
			topicClosure: topicClosure(problem.topics)
		});
	}

	const entryBySlug = new Map<string, Entry>();
	const paperBySlug = new Map<string, Entry[]>();
	const slugs = new Set<string>();
	const sortedAppearances = [...data.appearances].sort(
		(a, b) => Number(b.primary) - Number(a.primary) || (a.ordinal ?? 0) - (b.ordinal ?? 0)
	);
	for (const record of sortedAppearances) {
		const where =
			record.contestId === null
				? `competition "${record.competitionId}"`
				: `contest "${record.contestId}"`;
		const from = `the appearance of problem "${record.problemId}" in ${where}`;
		resolve(problemById, record.problemId, 'problem', from);
		const place = resolve(places, record.competitionId, 'competition', from);
		const contest = contestRefOf(record, from);
		const citation =
			contest && record.label !== null ? `${contest.slug}-${record.label.toLowerCase()}` : null;
		if (citation !== null) {
			if (slugs.has(citation)) {
				throw new Error(`Fixture is inconsistent: two appearances "${citation}".`);
			}
			slugs.add(citation);
		}

		const row = rowById.get(record.problemId);
		if (!row) continue; // a hidden problem is in no paper
		const appearance: Appearance = {
			...place,
			contest,
			label: record.label,
			printedLabel: record.label === null ? record.printedLabel : null,
			ordinal: record.ordinal,
			// the primary appearance comes first, and names the problem where it has no number
			slug: citation ?? row.appearances.at(0)?.slug ?? row.problem.id,
			sourceUrl: record.sourceUrl
		};
		const entry = { row, appearance };
		row.appearances.push(appearance);
		if (!entryBySlug.has(appearance.slug)) entryBySlug.set(appearance.slug, entry);
		if (!contest) continue;
		const paper = paperBySlug.get(contest.slug) ?? [];
		paper.push(entry);
		paperBySlug.set(contest.slug, paper);
	}
	for (const paper of paperBySlug.values()) {
		paper.sort(byPlace);
	}

	const rows = [...rowById.values()].filter((row) => row.appearances.length > 0);
	for (const row of rows) row.titles = wordsIn(row.appearances.map(placeOf).join('\n'));

	const orders = ordersOf(rows.map((row) => ({ row, appearance: row.appearances[0] })));
	for (const row of rows) row.orders = orders.get(row.appearances[0])!;
	const placeOrders = ordersOf(
		rows.flatMap((row) => row.appearances.map((appearance) => ({ row, appearance }))),
		(slug) => paperBySlug.get(slug)?.every(({ appearance }) => appearance.label === null) ?? false
	);

	for (const [alias, id] of Object.entries(data.aliases)) {
		resolve(problemById, id, 'problem', `alias "${alias}"`);
		const row = rowById.get(id);
		// no address for a problem that is hidden or not listed
		if (!row || row.appearances.length === 0) continue;
		// a live address is never taken over: `AMC10-2018-A-8` is still that very problem of that paper
		const key = alias.toLowerCase();
		if (!entryBySlug.has(key)) entryBySlug.set(key, { row, appearance: row.appearances[0] });
	}

	return {
		competitionBySlug,
		contestBySlug,
		assetById,
		rowById,
		rows,
		entryBySlug,
		paperBySlug,
		placeOrders,
		organisationOf,
		competitionOf
	};
}
