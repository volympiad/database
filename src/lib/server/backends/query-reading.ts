/**
 * What a query says besides words to look for: "usamo geometry" is a contest and a topic, "easy
 * inequalities" a topic and a range of difficulty, "aime 2020" a contest and a year. These become
 * filters, which the page shows, and the rest stays a query. Pure.
 *
 * The rules:
 *  - Quoted words are only ever looked for, and so is a long query or one with TeX in it.
 *  - A query that names one paper or one problem ("2020 AIME I", "IMO 1988 p6") stays whole, for the
 *    finder of places (`place-names.ts`). So does one whose words are all of one contest's name.
 *  - Otherwise it is read from the left, the longest name first: whole names of contests, and names
 *    of topics (`topic-names.ts`), which win where a name is both.
 *  - A name that is also a common word or a person's is a contest only by itself: "Fermat 2010" is,
 *    "fermat primes" is not.
 *  - A topic between other words is one of them: "infinitely many primes of the form 4n+3" is a sentence.
 *  - "Easy problems", with nothing else said, are the easiest first.
 *  - A year counts beside the name of a contest or topic. "2015 points" are points.
 *  - The letter of a paper stays with its contest: "amc 10a geometry" is geometry in "amc 10a".
 *  - The day of a contest is passed over where no paper is of that day: "USAMO 2019 day 2".
 *  - What one wants of the paper of a year is no word of it: "2019 AMC 8 answer key" is the 2019 AMC 8.
 *  - What is typed goes before what was chosen. Who asks for one paper or problem while another contest
 *    or other years are chosen means that paper.
 */
import { lowestTopics } from '../../search-params.ts';
import type { ProblemFilters, SortKey } from '../../vodb-model.ts';
import { inYears } from './browse-order.ts';
import type { Bounds } from './difficulty-words.ts';
import type { FindPlaces, NamedCompetition } from './place-names.ts';
import { createSegmenter, isName, splitQuery, type Segment } from './query-segments.ts';
import { asOneTopic, type TopicNames } from './topic-names.ts';

/** A query taken apart. The lists hold slugs. */
export interface QueryReading {
	competitions: string[];
	topics: string[];
	/** Whether a problem has to be about each of `topics`; else they are two meanings of one name. */
	everyTopic: boolean;
	/** `null` for an end that is open. */
	years: { first: number | null; last: number | null } | null;
	difficulty: Bounds | null;
	sort: SortKey | null;
	/** Whether `rest` names a paper or problem that is not of the contests and years chosen beside it. */
	isElsewhere: boolean;
	/** What is left to look for. */
	rest: string;
}

/** A query with nothing in it. */
export const NOTHING_READ: QueryReading = {
	competitions: [],
	topics: [],
	everyTopic: false,
	years: null,
	difficulty: null,
	sort: null,
	isElsewhere: false,
	rest: ''
};

/** Takes a query apart; `null` when there is nothing in it but words. `chosen` are the filters beside it. */
export type ReadQuery = (query: string, chosen: ProblemFilters) => QueryReading | null;

/** Longer than this a query is a sentence, most likely of the problem somebody is looking for. */
const MAX_WORDS = 10;
const HAS_TEX = /[\\$^={}<>|]/;
const DAY = /\s+day\s*[1-9]\b/i;
/** What people want of a paper. */
const WANTED = new Set(
	'answer answers exam exams key keys paper papers pdf solution solutions test tests'.split(' ')
);

/** A run of words that stays in the query. */
interface Part {
	from: number;
	to: number;
	/** Whether it names a paper, "amc 10a"; else it is words. */
	isPaper: boolean;
}

/** The contests with a letter of a paper behind them, each with the years around it. */
function papersIn(segments: Segment[]): Part[] {
	return segments.flatMap((segment, index) => {
		if (segment.kind !== 'competition') return [];
		let first = index;
		let last = index;
		while (segments[first - 1]?.kind === 'years') first--;
		while (['years', 'mark'].includes(segments[last + 1]?.kind)) last++;
		return segments.slice(index, last + 1).some(({ kind }) => kind === 'mark')
			? [{ from: segments[first].from, to: segments[last].to, isPaper: true }]
			: [];
	});
}

/** What is left between the names, without the fillers at the ends of each part. */
function leftOf(segments: Segment[], papers: Part[], isLeft: (segment: Segment) => boolean) {
	const parts: Part[] = [];
	let isOpen = false;
	for (const segment of segments) {
		const paper = papers.find(({ from, to }) => segment.from >= from && segment.to <= to);
		if (paper) {
			if (!parts.includes(paper)) parts.push(paper);
			isOpen = false;
		} else if (isLeft(segment)) {
			if (isOpen) parts[parts.length - 1].to = segment.to;
			else parts.push({ from: segment.from, to: segment.to, isPaper: false });
			isOpen = true;
		} else if (segment.kind !== 'filler' && segment.kind !== 'mark') {
			isOpen = false;
		}
	}
	return parts;
}

/** Words around a topic that make a sentence of them all. */
const SENTENCE_WORDS = 3;

/** The segments, with a topic between words as one of them; but no problem says that it is "geometry". */
function withoutTopicsInSentences(segments: Segment[]): Segment[] {
	const at = segments.flatMap(({ kind }, index) => (kind === 'word' ? index : []));
	if (at.length < SENTENCE_WORDS) return segments;
	const [first, last] = [at[0], at[at.length - 1]];
	return segments.map((segment, index) =>
		segment.kind === 'topic' &&
		index > first &&
		index < last &&
		segment.slugs.every((slug) => slug.includes('/'))
			? { kind: 'word', from: segment.from, to: segment.to }
			: segment
	);
}

/** The years of all segments together. */
function yearsIn(segments: Segment[]): QueryReading['years'] {
	const years = segments.flatMap((segment) => (segment.kind === 'years' ? segment : []));
	if (years.length === 0) return null;
	const firsts = years.flatMap(({ first }) => first ?? []);
	const lasts = years.flatMap(({ last }) => last ?? []);
	return {
		first: firsts.length > 0 ? Math.min(...firsts) : null,
		last: lasts.length > 0 ? Math.max(...lasts) : null
	};
}

const unique = <T>(values: T[]): T[] => [...new Set(values)];

/** The years of these papers. */
export const yearsOf = (papers: readonly { year: number | null }[]): ReadonlySet<number> =>
	new Set(papers.flatMap(({ year }) => year ?? []));

/** Prepares the names once. `known` are the years of which there is a paper. */
export function createQueryReader(
	competitions: NamedCompetition[],
	topics: TopicNames,
	findPlaces: FindPlaces,
	known: ReadonlySet<number>
): ReadQuery {
	const segmentsOf = createSegmenter(competitions, topics, known);

	/** The papers, or problems of a contest, that a query names to the end. */
	const placesNamed = (query: string) =>
		findPlaces(query).places.filter(
			({ isWhole, kind, label }) => isWhole && (kind === 'paper' || label !== null)
		);

	/**
	 * A query that names a paper or a problem stays as it is, but for the words before the name: "all
	 * USAMO problem 6".
	 */
	function readPlace(query: string, name: string, chosen: ProblemFilters): QueryReading | null {
		const isElsewhere = !placesNamed(name).some(
			({ kind, competition, year }) =>
				(!chosen.competitions?.length || chosen.competitions.includes(competition)) &&
				(kind === 'competition' || inYears(year, chosen))
		);
		return name === query && !isElsewhere ? null : { ...NOTHING_READ, isElsewhere, rest: name };
	}

	/** A name without the day that no paper has; `null` where a paper has it, or nothing is named. */
	function withoutDay(query: string): string | null {
		if (!DAY.test(query) || query.includes('"') || placesNamed(query).length > 0) return null;
		const name = query.replace(DAY, '');
		return findPlaces(name).places.length > 0 ? name : null;
	}

	return (query, chosen) => {
		if (HAS_TEX.test(query)) return null;
		const { words, textOf } = splitQuery(query);
		if (words.length > MAX_WORDS) return null;
		const name = withoutDay(query);
		if (name !== null) return { ...NOTHING_READ, rest: name };

		const hasContest = Boolean(chosen.competitions?.length);
		const segments = withoutTopicsInSentences(
			segmentsOf(words, !hasContest && !chosen.topics?.length)
		);
		const others = segments.filter(({ kind }) => kind === 'word');
		const isOfYear = ['competition', 'years'].every((kind) =>
			segments.some((segment) => segment.kind === kind)
		);
		if (isOfYear && others.length > 0 && others.every(({ from }) => WANTED.has(words[from].text))) {
			const named = leftOf(segments, [], ({ kind }) => kind !== 'word' && kind !== 'filler');
			return { ...NOTHING_READ, rest: named.map(({ from, to }) => textOf(from, to)).join(' ') };
		}
		const papers = papersIn(segments).filter(
			({ from, to }) => findPlaces(textOf(from, to)).places.length > 0
		);
		const read = segments.filter(
			({ from, to }) => !papers.some((paper) => from >= paper.from && to <= paper.to)
		);
		// "easy" says how difficult when it is said of something, or is all there is
		const isOfDifficulty =
			segments.some(
				(segment) => isName(segment) || (segment.kind === 'difficulty' && segment.isPlain)
			) || segments.every(({ kind }) => kind === 'difficulty' || kind === 'filler');
		// a letter that belongs to no paper is not looked for: it is in every text
		const parts = leftOf(
			segments,
			papers,
			({ kind }) => kind === 'word' || (kind === 'difficulty' && !isOfDifficulty)
		);

		const contests = read.flatMap((part) => (part.kind === 'competition' ? part.slugs : []));
		const subjects = read.flatMap((part) => (part.kind === 'topic' ? [part.slugs] : []));
		const years = yearsIn(read);
		const [difficulty] = read.flatMap((part) =>
			part.kind === 'difficulty' && isOfDifficulty ? part : []
		);
		const isContestAlone = parts.length === 0 && subjects.length === 0 && !difficulty;
		const isRead = contests.length + subjects.length > 0 || years !== null || Boolean(difficulty);
		if (!isRead && papers.length === 0) return null;
		if (!isContestAlone && !query.includes('"')) {
			const start = segments.findIndex(({ kind }) => kind !== 'filler');
			const isPlace = placesNamed(query).length > 0;
			const name = isPlace || start <= 0 ? query : textOf(segments[start].from, words.length);
			if (isPlace || placesNamed(name).length > 0) return readPlace(query, name, chosen);
			const [place] = findPlaces(query).places;
			if (place?.relevance > 0 && parts.some(({ isPaper }) => !isPaper)) return null;
		}
		if (!isRead) return null;

		// the problems of one contest are about as hard as each other: there the word gives an order
		const isOrder = difficulty?.sort && (hasContest || contests.length > 0 || !difficulty.bounds);
		const isAllThereIs = parts.length + subjects.length === 0 && years === null;
		const isEasiestFirst = isAllThereIs && difficulty?.sort === 'easiest';
		return {
			competitions: unique(contests),
			// a name of two topics means either only while nothing else says what is meant
			topics: unique(subjects.length > 1 ? subjects.map(asOneTopic) : subjects.flat()),
			everyTopic: subjects.length > 1,
			years,
			difficulty: isOrder ? null : (difficulty?.bounds ?? null),
			sort: isOrder || isEasiestFirst ? difficulty.sort : null,
			isElsewhere: false,
			rest: parts.map(({ from, to }) => textOf(from, to)).join(' ')
		};
	};
}

/**
 * A search with what its query says turned into filters; the same object when it says nothing but
 * words.
 */
export function understood(filters: ProblemFilters, read: ReadQuery): ProblemFilters {
	const reading = filters.q === undefined ? null : read(filters.q, filters);
	// what is left may be a name now that its parts stand together; it is shorter every time
	return reading ? understood(withReading(filters, reading), read) : filters;
}

/**
 * A search with a query taken apart in place of its own. What is typed goes before what was chosen:
 * another contest, year or difficulty takes the place of the one before, while a topic narrows the
 * search further.
 */
export function withReading(filters: ProblemFilters, reading: QueryReading): ProblemFilters {
	const { competitions, years, difficulty, sort, rest } = reading;
	const next: ProblemFilters = { ...filters };
	if (rest) next.q = rest;
	else delete next.q;
	if (reading.isElsewhere) {
		delete next.competitions;
		delete next.yearFrom;
		delete next.yearTo;
	}
	if (competitions.length > 0) next.competitions = competitions.toSorted();
	if (reading.topics.length > 0) {
		const chosen = filters.topics ?? [];
		const isOne = chosen.length > 0 && !reading.everyTopic;
		const added = isOne ? [asOneTopic(reading.topics)] : reading.topics;
		next.topics = lowestTopics(unique([...chosen, ...added]).sort());
		if (next.topics.length > 1 && (reading.everyTopic || chosen.length > 0)) next.everyTopic = true;
		else delete next.everyTopic;
	}
	if (years) {
		next.yearFrom = years.first ?? undefined;
		next.yearTo = years.last ?? undefined;
	}
	if (difficulty) [next.difficultyMin, next.difficultyMax] = [difficulty.min, difficulty.max];
	if (sort) next.sort = sort;
	if (!next.q && next.sort === 'relevance') delete next.sort;
	return next;
}
