/**
 * A query cut into names of contests and topics, years, words of difficulty, and other words. What is
 * made of them is `query-reading.ts`, which has the rules. Pure.
 */
import { contestWord, isYear } from '../../name-words.ts';
import { difficultyAt, type DifficultyPhrase } from './difficulty-words.ts';
import { COMMON_WORDS, type CompetitionName, type NamedCompetition } from './place-names.ts';
import { plainWords, type TopicNames } from './topic-names.ts';

/** Words that say nothing between names: "problems from the USAMO about geometry". */
const FILLERS = new Set(
	`a about all an and any at by contest contests competition competitions for from in math
	mathematical mathematics maths of olympiad olympiads on or problem problems question questions
	some the to topic topics with`.split(/\s+/)
);

/** A paper of an edition, right after the contest or the year: "AMC 10 A", "AIME II". */
const PAPER_MARK = /^(?:[a-d]|i{1,3}|iv)$/;
/** "1990s": the years from its number on. */
const DECADE = /^(?:1[89]|20)\d0s$/;
/** "1998/99" is the name of a paper and no year, and "3.5" is one number. */
const ONE_WORD = /^\d{4}\/\d{2,4}$|^\d+\.\d+$/;
/** What is written as one and says two things: "6.5-7.5", "2015+", "~7". */
const NUMBERS = /^(~?)(\d+(?:\.\d+)?)(?:[-–](\d+(?:\.\d+)?)|(\+))?$/;

/** Years by one of them; `null` where they are open. */
type Years = [first: number | null, last: number | null];
const YEARS_FROM = new Map<string, (year: number) => Years>([
	['since', (year) => [year, null]],
	['after', (year) => [year + 1, null]],
	['before', (year) => [null, year - 1]],
	['until', (year) => [null, year]]
]);
/** After a year: "2015 onwards", and "from 2015 on" at the end of a query or before words of difficulty. */
const ONWARDS = new Set(['onward', 'onwards']);

/** A word of the number of a problem. */
const NUMBER = /^(?:\p{L}{1,2}|\p{N}{1,4})$/u;

interface Word {
	text: string;
	/** The part of the query, between spaces, that it is from. */
	token: number;
}

export interface SplitQuery {
	words: Word[];
	/** The words from one position to another as they were typed. */
	textOf(from: number, to: number): string;
}

/** The words of what stands between two spaces. What is in quotes is one word, which is no name. */
function wordsOf(text: string): string[] {
	if (text.startsWith('"')) return [text];
	const lower = text.toLowerCase();
	if (ONE_WORD.test(text) || DECADE.test(lower)) return [lower];
	const [, about, first, last, onwards] = NUMBERS.exec(text) ?? [];
	if (first === undefined) return plainWords(text);
	return [
		...(about ? ['about'] : []),
		first,
		...(last ? [last] : []),
		...(onwards ? ['onwards'] : [])
	];
}

export function splitQuery(query: string): SplitQuery {
	const tokens = query.match(/"[^"]*"?|[^\s"]+/g) ?? [];
	const words = tokens.flatMap((text, token): Word[] =>
		wordsOf(text).map((word) => ({ text: word, token }))
	);
	const sizeOf = (list: Word[], token: number) =>
		list.filter((word) => word.token === token).length;
	return {
		words,
		textOf(from, to) {
			const run = words.slice(from, to);
			return [...new Set(run.map(({ token }) => token))]
				.map((token) =>
					sizeOf(run, token) === sizeOf(words, token)
						? tokens[token]
						: run.flatMap((word) => (word.token === token ? word.text : [])).join('')
				)
				.join(' ');
		}
	};
}

/** Words `from` up to, and not including, `to`. */
export type Segment = { from: number; to: number } & (
	| { kind: 'competition' | 'topic'; slugs: string[] }
	| {
			kind: 'years';
			first: number | null;
			last: number | null;
			/** Whether it is more than a year, which beside words that are no name may be any number. */
			isSpan: boolean;
	  }
	| ({ kind: 'difficulty' } & Omit<DifficultyPhrase, 'length'>)
	| { kind: 'filler' | 'mark' | 'word' }
);

export const isName = ({ kind }: Segment): boolean => kind === 'competition' || kind === 'topic';

/**
 * Prepares the names once. `known` are the years of which there is a paper. `isWholeSearch`: no contest
 * or topic has been chosen beside the query.
 */
export function createSegmenter(
	competitions: NamedCompetition[],
	topics: TopicNames,
	known: ReadonlySet<number>
): (words: Word[], isWholeSearch: boolean) => Segment[] {
	const byName = new Map<string, (Omit<CompetitionName, 'name'> & { slug: string })[]>();
	let longest = topics.longest;
	for (const { slug, names } of competitions) {
		for (const { name, ...years } of names) {
			const words = plainWords(name).map(contestWord);
			const key = words.join(' ');
			byName.set(key, [...(byName.get(key) ?? []), { slug, ...years }]);
			longest = Math.max(longest, words.length);
		}
	}

	/** The contests these words are a whole name of, in a query with these years. */
	const competitionsNamed = (words: string[], years: number[]): string[] => [
		...new Set(
			(byName.get(words.map(contestWord).join(' ')) ?? [])
				.filter(
					({ yearFrom, yearTo }) =>
						(yearFrom === null && yearTo === null) ||
						years.some((year) => year >= (yearFrom ?? year) && year <= (yearTo ?? year))
				)
				.map(({ slug }) => slug)
		)
	];

	return (words, isWholeSearch) => {
		const texts = words.map(({ text }) => text);
		const years = texts.flatMap((text) => {
			if (isYear(text)) return [Number(text)];
			return DECADE.test(text)
				? Array.from({ length: 10 }, (_, year) => parseInt(text) + year)
				: [];
		});
		const isOfYears = (text: string) =>
			isYear(text) || DECADE.test(text) || YEARS_FROM.has(text) || ONWARDS.has(text);
		const isAlone =
			isWholeSearch && texts.filter((text) => !FILLERS.has(text) && !isOfYears(text)).length === 1;

		/** The longest name that begins here. */
		function nameAt(from: number): Segment | undefined {
			for (let to = Math.min(from + longest, words.length); to > from; to--) {
				const run = texts.slice(from, to);
				const cut = texts.filter((_, at) => at >= to && words[at].token === words[to - 1].token);
				const found = topics.named(run);
				if (found.length > 0 && cut.length === 0) {
					return { kind: 'topic', slugs: found.map(({ slug }) => slug), from, to };
				}
				// "Cauchy functional equation" is not of the Cauchy-Schwarz inequality
				if (topics.within(run) && cut.length === 0) return { kind: 'word', from, to };
				// "amc10a" goes on with its paper; "imo-style" does not name the IMO
				if (!cut.every((text) => PAPER_MARK.test(text) || isYear(text))) continue;
				if (run.length === 1 && COMMON_WORDS.has(run[0]) && !isAlone) continue;
				const slugs = competitionsNamed(run, years);
				if (slugs.length > 0) return { kind: 'competition', slugs, from, to };
			}
			return undefined;
		}

		/** "2015", a range, "2010-2015" or "2010 to 2015", a decade, "2010s", or "since 2015". */
		function yearsAt(from: number): Segment | undefined {
			const span = ([first, last]: Years, to: number): Segment => ({
				kind: 'years',
				first,
				last,
				isSpan: true,
				from,
				to
			});
			const text = texts[from];
			if (DECADE.test(text)) return span([parseInt(text), parseInt(text) + 9], from + 1);
			const next = texts[from + 1] ?? '';
			const yearsFrom = YEARS_FROM.get(text);
			if (yearsFrom && isYear(next)) return span(yearsFrom(Number(next)), from + 2);
			if (!isYear(text)) return undefined;
			const year = Number(text);
			const isFromOn =
				texts[from - 1] === 'from' &&
				next === 'on' &&
				(from + 2 === texts.length || difficultyAt(texts, from + 2) !== null);
			if (ONWARDS.has(next) || isFromOn) return span([year, null], from + 2);
			const end = next === 'to' ? from + 2 : from + 1;
			if (isYear(texts[end] ?? '')) {
				const other = Number(texts[end]);
				return span([Math.min(year, other), Math.max(year, other)], end + 1);
			}
			return { kind: 'years', first: year, last: year, isSpan: false, from, to: from + 1 };
		}

		function difficultyFrom(from: number): Segment | undefined {
			const phrase = difficultyAt(texts, from);
			if (!phrase) return undefined;
			const { length, ...asked } = phrase;
			return { kind: 'difficulty', ...asked, from, to: from + length };
		}

		function kindOf(text: string, before: Segment | undefined): 'filler' | 'mark' | 'word' {
			const isInPlace = before?.kind === 'competition' || before?.kind === 'years';
			if (isInPlace && PAPER_MARK.test(text)) return 'mark';
			return FILLERS.has(text) ? 'filler' : 'word';
		}

		const segments: Segment[] = [];
		for (let at = 0; at < words.length; at = segments.at(-1)!.to) {
			const before = segments.at(-1);
			// a name does not begin inside "non-cyclic", nor a year but in "amc2015"
			const isInside = at > 0 && words[at].token === words[at - 1].token;
			segments.push(
				(isInside ? undefined : nameAt(at)) ??
					(isInside && before?.kind !== 'competition' ? undefined : yearsAt(at)) ??
					(isInside ? undefined : difficultyFrom(at)) ?? {
						kind: kindOf(texts[at], before),
						from: at,
						to: at + 1
					}
			);
		}
		const parts = segments.map((segment, index) =>
			isOfNumber(segments, index, texts) ? asWord(segment) : segment
		);
		return parts.map((part, index) =>
			part.kind === 'years' && !isSaid(parts, index, known, texts) ? asWord(part) : part
		);
	};
}

const asWord = ({ from, to }: Segment): Segment => ({ kind: 'word', from, to });

/** "The divisors of 2020" are those of a number; but "geometry of 2020" is of a year, as a contest is. */
function isOfNumber(segments: Segment[], index: number, texts: string[]): boolean {
	const topic = segments[index];
	const after = segments[index + 2];
	return (
		topic.kind === 'topic' &&
		topic.slugs.every((slug) => slug.includes('/')) &&
		texts[topic.to] === 'of' &&
		after?.kind === 'years' &&
		!after.isSpan
	);
}

/**
 * Whether these are years, and not a number in the text of a problem: a name stands next to them, or with
 * nothing between that would part them. "2010s" or "2010 to 2015" by itself is years as well, and so is
 * "2015", for there are papers of that year.
 */
function isSaid(
	segments: Segment[],
	index: number,
	known: ReadonlySet<number>,
	texts: string[]
): boolean {
	const years = segments[index];
	const isAlone = segments.every(({ kind }) => kind === 'years' || kind === 'filler');
	if (isAlone && years.kind === 'years' && (years.isSpan || known.has(years.first!))) return true;
	/** "ISL G3 2015-2020": what may be the number of a problem parts no name from its years. */
	const isNumber = ({ from, to }: Segment) =>
		years.kind === 'years' &&
		years.isSpan &&
		texts.slice(from, to).every((text) => NUMBER.test(text));
	const parts = (segment: Segment) =>
		!['filler', 'difficulty', 'mark', 'years'].includes(segment.kind) && !isNumber(segment);
	const before = segments.slice(0, index).findLast(parts);
	const after = segments.slice(index + 1).find(parts);
	return [before, after].some((segment) => segment !== undefined && isName(segment));
}
