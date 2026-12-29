/**
 * What a query names, when it names a place: "2018 AMC 10A Problem 8", "ISL 2010 N5", "Kurschak".
 * Both backends ask this one finder, which knows the names of every competition and paper, so that
 * they agree on what a name means and on the order of what it finds. Pure.
 *
 * A place is meant when the query says nothing the place's own name does not: every word of it is a
 * whole word of ONE name. (Words of several places of a problem never add up to a match.) A number
 * may be that of a problem there, see `place-readings.ts`. Words of mathematics alone hardly mean a
 * contest whose name says more: what is about circles comes before the Berkeley Math Circle.
 */
import { isYear, nameWords } from '../../name-words.ts';
import { collator } from './browse-order.ts';
import { namesInDigits, namesInYear, type NamedPaper, type PaperName } from './paper-names.ts';
import {
	COMPETITION_WORD,
	OLYMPIAD,
	READ_AS_LABEL,
	otherReadings,
	usualReadings,
	wordsOfName,
	wordsOfQuery,
	type PlaceReading
} from './place-readings.ts';

export interface NamedCompetition {
	slug: string;
	/** Everything it is called, codes included. */
	names: CompetitionName[];
}

export interface CompetitionName {
	name: string;
	/** The years for which the name means this competition; `null` where there is no bound. */
	yearFrom: number | null;
	yearTo: number | null;
}

/** A place that is meant, or the problem with this number there. */
export interface MeantPlace {
	kind: 'competition' | 'paper';
	slug: string;
	/** Slug of the contest: of a paper the one it is of. */
	competition: string;
	/** Of the paper. */
	year: number | null;
	/** As `labelKey` gives it; `null` for all problems of the place. */
	label: string | null;
	/** Of the place; the problems of a paper come after it by their positions, up to `PLACE_STEP`. */
	relevance: number;
	/** Whether the query names it to the end: the competition, and the paper unless a problem is asked for. */
	isWhole: boolean;
	/** Whether the name is a word that most queries mean otherwise: "limit 5". */
	isOrdinary: boolean;
}

export interface MeantPlaces {
	/** The best match first. */
	places: MeantPlace[];
}

/**
 * Whether the query names a paper or a problem to the end: then it asks for what is there, and not for
 * texts with its words in them. The I of "2020 AIME I" is in half of all texts.
 */
export const namesPlace = ({ places: [first] }: MeantPlaces): boolean =>
	first !== undefined &&
	first.isWhole &&
	(first.kind === 'paper' || first.label !== null) &&
	!first.isOrdinary;

/**
 * Where a problem is named to the end, others can be meant only if they are of a contest with one word more in its name:
 * "IMO 2022 2" may be of the shortlist, but is not of a test for the IMO, nor all of the second test. "AIME 2012 2" may
 * be all of the AIME II.
 */
function besideFirst<T extends Omit<MeantPlace, 'relevance'> & { cost: number }>(found: T[]): T[] {
	const [first] = found;
	if (!first?.isWhole || first.label === null || first.isOrdinary) return found;
	return found.filter(
		({ label, isWhole, cost }) =>
			(label !== null || isWhole) && cost < first.cost + 2 * COMPETITION_WORD
	);
}

/** A problem's label as it is compared: `N5`, `n5` and `N 5` are one. */
export const labelKey = (label: string): string => nameWords(label).join('');

/** Contests whose one-word name says something else in most queries. */
export const COMMON_WORDS: ReadonlySet<string> = new Set(
	`bolyai caps cayley centro danube durer euclid fermat galois gauss gulf hypatia ill irish league
	limit pascal pen rice safest schweitzer soros stems`.split(/\s+/)
);

/**
 * How much worse a match is for any number of words of the paper's name that were not asked for: less than
 * for one of the competition's, for "IMO 2022" means the IMO, not its shortlist.
 */
const MAX_PAPER_WORDS = COMPETITION_WORD - 1;
/**
 * How much worse it is to read a number as that of a round when nobody said "round": a little worse than as the number
 * of a problem. "BMO 2015 1" is a problem first.
 */
const UNSAID_ROUND = READ_AS_LABEL + 10;
/** How much less that is for the word "olympiad", which a country has one of. */
const OLYMPIAD_LESS = 10;
/** How much worse a match is by words of mathematics alone: more than all the others together. */
const ONLY_MATHEMATICS = 1e6;

/** `words` without those of `name`, each taken once. */
function without(words: string[], name: string[]): string[] {
	const left = [...words];
	for (const word of name) {
		const at = left.indexOf(word);
		if (at !== -1) left.splice(at, 1);
	}
	return left;
}

const isNumber = (word: string): boolean => /^\p{N}+$/u.test(word);

/** Whether one of the numbers in `said` is in this name behind a word that was not said. */
const hasUnsaidRound = (name: string[], said: string[]): boolean =>
	name.some(
		(word, at) =>
			at > 0 &&
			isNumber(word) &&
			!isYear(word) &&
			said.includes(word) &&
			!isNumber(name[at - 1]) &&
			!said.includes(name[at - 1])
	);

/** The words of a name, and all of them as one: "USATST". */
const spellingsOf = (words: string[]): string[][] =>
	words.length > 1 && !words.some(isNumber) ? [words, [words.join('')]] : [words];

interface Competition {
	slug: string;
	isShortlist: boolean;
	names: (Omit<CompetitionName, 'name'> & { words: string[] })[];
	papers: { slug: string; year: number | null; names: PaperName[] }[];
}

const covers = ({ yearFrom, yearTo }: Omit<CompetitionName, 'name'>, year: number | null) =>
	(yearFrom === null || (year !== null && year >= yearFrom)) &&
	(yearTo === null || (year !== null && year <= yearTo));

/** "Circles" and "circle" are one word of mathematics. */
const singular = (word: string) => word.replace(/s$/, '');

/**
 * Finds the places a query means. `chosen` are the contests it is typed beside: there "G3" is a problem of theirs.
 */
export type FindPlaces = (query: string, chosen?: readonly string[]) => MeantPlaces;

/** Prepares the names once. `topics` are the names of the topics. */
export function createPlaceFinder(
	competitions: NamedCompetition[],
	papers: NamedPaper[],
	topics: string[]
): FindPlaces {
	const mathematics = new Set(topics.flatMap(nameWords).map(singular));
	const isMathematics = (word: string) => mathematics.has(singular(word));
	const vocabulary = new Set<string>();
	const read = (words: string[]) => {
		for (const word of words) vocabulary.add(word);
		return words;
	};
	const index = new Map<string, Competition>(
		competitions.map(({ slug, names }) => {
			const all = names.flatMap(({ name, ...years }) =>
				spellingsOf(wordsOfName(name)).map((words) => ({ ...years, words: read(words) }))
			);
			const isShortlist = all.some(({ words }) => words.includes('shortlist'));
			return [slug, { slug, isShortlist, names: all, papers: [] }];
		})
	);
	const byYear = Map.groupBy(papers, ({ competition, year }) => `${competition} ${year}`);
	for (const ofYear of byYear.values()) {
		const names = namesInYear(ofYear).map(namesInDigits);
		for (const [at, { slug, competition, year }] of ofYear.entries()) {
			for (const { words } of names[at]) read(words);
			index.get(competition)?.papers.push({ slug, year, names: names[at] });
		}
	}

	/** The places of one contest with what the reading says beside its name, `left`. */
	function* placesOf(
		{ slug: competition, papers }: Competition,
		{ yearFrom, yearTo }: Omit<CompetitionName, 'name'>,
		left: string[]
	): Generator<
		Pick<MeantPlace, 'kind' | 'slug' | 'competition' | 'year'> & { more: number; isSaid: boolean }
	> {
		if (left.length === 0 && yearFrom === null && yearTo === null) {
			yield {
				kind: 'competition',
				slug: competition,
				competition,
				year: null,
				more: 0,
				isSaid: true
			};
			return;
		}
		for (const { slug, year, names } of papers) {
			if (!covers({ yearFrom, yearTo }, year)) continue;
			for (const { words, isInDigits } of names) {
				if (without(left, words).length > 0) continue;
				const more = Math.min(words.length - left.length, MAX_PAPER_WORDS);
				const isUnsaid = hasUnsaidRound(words, left);
				yield {
					kind: 'paper',
					slug,
					competition,
					year,
					more: more + (isUnsaid || isInDigits ? UNSAID_ROUND : 0),
					isSaid: more === 0 && !isUnsaid
				};
			}
		}
	}

	return (query, chosen = []) => {
		const found = new Map<string, Omit<MeantPlace, 'relevance'> & { cost: number }>();
		const beside = chosen.flatMap((slug) => index.get(slug) ?? []);

		function add(reading: PlaceReading): void {
			const { asked, labels, cost, needsWholeName, needsShortlist } = reading;
			// most queries name no place, and end here
			if (!asked.every((word) => vocabulary.has(word))) return;
			function addAll(
				competition: Competition,
				name: Competition['names'][number],
				left: string[]
			) {
				const said = without(asked, left);
				const unsaid = without(name.words, said);
				const missing = unsaid.length;
				// "UK BMO1" is not what "BMO 2015 1" says
				if (missing > 0 && said.some(isNumber)) return;
				if (needsWholeName && unsaid.some((word) => word !== OLYMPIAD)) return;
				const beyond = missing * COMPETITION_WORD - (unsaid.includes(OLYMPIAD) ? OLYMPIAD_LESS : 0);
				const vague = missing > 0 && said.every(isMathematics) ? ONLY_MATHEMATICS : 0;
				const saysElse = said.every((word) => isMathematics(word) || COMMON_WORDS.has(word));
				for (const { more, isSaid, ...place } of placesOf(competition, name, left)) {
					for (const { label, cost: labelCost } of labels) {
						const total = beyond + vague + more + cost + labelCost;
						const key = keyOf({ ...place, label });
						if (total >= (found.get(key)?.cost ?? Infinity)) continue;
						const isWhole = missing === 0 && (label !== null || isSaid);
						const isOrdinary = said.length > 0 ? saysElse : Number(label) > LAST_NUMBER;
						found.set(key, { ...place, label, cost: total, isWhole, isOrdinary });
					}
				}
			}
			for (const competition of index.values()) {
				if (needsShortlist && !competition.isShortlist) continue;
				for (const name of competition.names) {
					const left = without(asked, name.words);
					// "2018" or "algebra" alone is a word of many papers and names none
					if (left.length < asked.length) addAll(competition, name, left);
				}
			}
			if (labels.every(({ label }) => label === null)) return;
			for (const competition of beside) {
				if (!needsShortlist || competition.isShortlist) addAll(competition, NAMELESS, asked);
			}
		}

		const words = wordsOfQuery(query);
		for (const reading of usualReadings(words)) add(reading);
		if (found.size === 0) for (const reading of otherReadings(words)) add(reading);

		const sorted = [...found.values()].sort(
			(a, b) => a.cost - b.cost || (b.year ?? 0) - (a.year ?? 0) || collator.compare(a.slug, b.slug)
		);
		const places = besideFirst(sorted).map(({ cost, ...place }, rank): MeantPlace => {
			const relevance = (cost < ONLY_MATHEMATICS ? NAMED_BY_PLACE : 0) - rank * PLACE_STEP;
			return { ...place, relevance };
		});
		return { places };
	};
}

/** Beside a contest that is chosen "7" is its seventh problem; "100" is more likely in a text. */
const LAST_NUMBER = 30;

/** A contest that is chosen needs no name. */
const NAMELESS: Competition['names'][number] = { words: [], yearFrom: null, yearTo: null };

const keyOf = ({ kind, slug, label }: Pick<MeantPlace, 'kind' | 'slug' | 'label'>) =>
	`${kind} ${slug} ${label ?? ''}`;

/**
 * Relevance of what a query names: the places in the order the finder gives them, each in the order of its paper.
 * That is above any match of words, which is more than 0 and stays far below; but a place named by words of
 * mathematics alone is below them, at 0 or less.
 */
const NAMED_BY_PLACE = 1e9;
/** Room for the positions in one paper; a problem without one comes last. */
export const PLACE_STEP = 1000;
