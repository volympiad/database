/**
 * The ways to read the words of a query as the name of a place: which of them may be the number of a problem
 * there, and which a year in short. What such a name means, `place-names.ts` finds out. Pure.
 */
import { contestWord, isYear, nameWords } from '../../name-words.ts';
import { COUNTRIES } from './countries.ts';

/** How much worse a match is for a word of a competition's name that was not asked for. */
export const COMPETITION_WORD = 100;
/**
 * How much worse it is to read a number as that of a problem: more than any words of a paper or one word of a
 * competition, so that "2018 AMC 10" is the AMC 10 and not number 10 of an AMC 8, but less than two, so that
 * "IMO 2011 2" is of the IMO and not of a test for it.
 */
export const READ_AS_LABEL = 1.5 * COMPETITION_WORD;
/**
 * "IMO 1988 P6": a `p` before the number is read as the word "problem", unless the paper has a P6. And "grade 11
 * problem 8" is 11.8 of a paper without an 8. The least there is between two costs.
 */
const READ_OTHERWISE = 0.5;
/** "USAMO 98" is of 1998 before it is a number 98. */
const READ_AS_YEAR = 10;

/** `N5`, `9.1`, `B 12 c`: no label is written in more words. */
const MAX_LABEL_WORDS = 3;

/** One way to read a query. */
export interface PlaceReading {
	/** The words that name the place. */
	asked: string[];
	/** The numbers meant there, as `labelKey` gives them; `null` for the whole place. */
	labels: { label: string | null; cost: number }[];
	cost: number;
	/** Whether it holds only beside the whole name of a contest, as a year of two digits does. */
	needsWholeName: boolean;
	/** Whether it holds only for a shortlist, which numbers its problems by subject. */
	needsShortlist: boolean;
}

/** They stand in some names and are left out of them as often. */
const SAYS_NOTHING = new Set(['of', 'the']);

const wordOf = (word: string): string => COUNTRIES.get(word) ?? contestWord(word);

/** What the name of a country leaves out: "Vietnam 2007 3" is of its olympiad before its other contests. */
export const OLYMPIAD = 'mo';
const withShortOlympiad = (text: string): string =>
	text.replace(/(?<!\p{L})(?:math(?:s|ematics|ematical)?\s+)?olympiad(?!\p{L})/giu, OLYMPIAD);

/** The words of the name of a place. "Problem" is in the title of every problem and means nothing. */
export const wordsOfName = (name: string): string[] =>
	nameWords(withShortOlympiad(name))
		.filter((word) => word !== 'problem' && word !== 'prob' && !SAYS_NOTHING.has(word))
		.map(wordOf);

interface Word {
	text: string;
	/** What stands between it and the word before it. */
	gap: string;
}

/** Between a place and what is asked of it: "problem 5 from the USAMO 2003", "IMO 1988 6 solution". */
const BESIDE_A_NAME = new Set([
	...SAYS_NOTHING,
	...['from', 'in', 'at', 'on', 'solution', 'solutions', 'answer', 'answers']
]);
/** The mark of a number, which is then nothing else. */
const MARK = '#';
const MARKS =
	/#|№|(?<![\p{L}\p{N}])(?:problems?|probs?|question|number|no|nr|q)(?![\p{L}])\.?(?=\s*\S{0,3}\p{N})/giu;
const UNMARKED = new Set(['problem', 'problems', 'prob']);

export function wordsOfQuery(query: string): Word[] {
	const words: Word[] = [];
	const text = withShortOlympiad(query).replace(MARKS, ` ${MARK} `);
	let end = 0;
	for (const match of text.matchAll(/#|\p{L}[\p{L}\p{Mn}]*|\p{N}+/gu)) {
		const [word] = match[0] === MARK ? [MARK] : nameWords(match[0]);
		const gap = text.slice(end, match.index);
		end = match.index + match[0].length;
		if (word && !BESIDE_A_NAME.has(word) && !UNMARKED.has(word)) {
			words.push({ text: wordOf(word), gap });
		}
	}
	return words;
}

/** "AIME 10-15": all of these problems. */
const isRange = (words: Word[]): boolean =>
	words.length === 2 &&
	words.every(({ text }) => /^\p{N}{1,2}$/u.test(text)) &&
	/^\s*[-–]\s*$/.test(words[1].gap) &&
	Number(words[0].text) < Number(words[1].text);

const isNumber = ({ text }: Word): boolean => /^\p{N}+$/u.test(text);

/** "B.4834" of a journal that counts on. With a space before it "B 2016" is a paper and its year. */
const isLongNumber = (words: Word[], at: number): boolean =>
	/^\p{L}$/u.test(words[at - 1]?.text ?? '') &&
	/^\p{N}{4}$/u.test(words[at].text) &&
	(!isYear(words[at].text) || !/\s/.test(words[at].gap));

/** Whether these words can be a label: a number, not a year, perhaps with a letter or two. "9.1" is one, "9 1" are two. */
function canBeLabel(words: Word[]): boolean {
	const areShort = words.every(
		({ text }, at) => /^(?:\p{L}{1,2}|\p{N}{1,3})$/u.test(text) || isLongNumber(words, at)
	);
	const areTwo = words.some(
		(word, at) => at > 0 && isNumber(word) && isNumber(words[at - 1]) && /\s/.test(word.gap)
	);
	return areShort && words.some(isNumber) && (!areTwo || isRange(words));
}

/** The number in "grade 11". */
const gradeIn = (words: Word[]): string | undefined =>
	words.find((word, at) => words[at - 1]?.text === 'grade' && isNumber(word))?.text;

/** The numbers these words can stand for, in the paper that the words `beside` them name. */
function labelsOf(words: Word[], beside: Word[]): PlaceReading['labels'] {
	if (isRange(words)) {
		const [first, last] = words.map(({ text }) => Number(text));
		return Array.from({ length: last - first + 1 }, (_, index) => ({
			label: String(first + index),
			cost: READ_AS_LABEL
		}));
	}
	const asWritten = { label: words.map(({ text }) => text).join(''), cost: READ_AS_LABEL };
	const otherwise = (label: string) => [asWritten, { label, cost: READ_AS_LABEL + READ_OTHERWISE }];
	if (words.length === 2 && words[0].text === 'p') return otherwise(words[1].text);
	const grade = words.length === 1 ? gradeIn(beside) : undefined;
	return grade ? otherwise(grade + asWritten.label) : [asWritten];
}

const LAST_SHORT_YEAR = 30;

/** The reading, and the one in which a number of two digits is a year. Up to '30 it is said with a mark or beside a number. */
function* withShortYear(words: Word[], labels: PlaceReading['labels']): Generator<PlaceReading> {
	const asked = words.map(({ text }) => text);
	const reading = { labels, needsShortlist: false };
	yield { ...reading, asked, cost: 0, needsWholeName: false };
	if (asked.some(isYear)) return;
	const isNumbered = labels.some(({ label }) => label !== null);
	for (const [at, { text, gap }] of words.entries()) {
		if (!/^\d\d$/.test(text)) continue;
		const isLate = Number(text) > LAST_SHORT_YEAR;
		if (!isLate && !isNumbered && !/['’]$/.test(gap)) continue;
		const year = `${isLate ? 19 : 20}${text}`;
		yield { ...reading, asked: asked.with(at, year), cost: READ_AS_YEAR, needsWholeName: true };
	}
}

const WHOLE_PLACE: PlaceReading['labels'] = [{ label: null, cost: 0 }];

/** The readings in which the words from one position on are the number of a problem. */
function* withLabelAt(words: Word[], from: number, sizes: number[]): Generator<PlaceReading> {
	for (const size of sizes) {
		const label = words.slice(from, from + size);
		if (label.length < size || !canBeLabel(label)) continue;
		const beside = words.toSpliced(from, size);
		yield* withShortYear(beside, labelsOf(label, beside));
	}
}

const SIZES = Array.from({ length: MAX_LABEL_WORDS }, (_, index) => index + 1);

const withoutMarks = (words: Word[]): Word[] => words.filter(({ text }) => text !== MARK);

const LETTER_OF_SUBJECT = new Map([
	['algebra', 'a'],
	['combinatorics', 'c'],
	['geometry', 'g'],
	['number theory', 'n']
]);
const SECTIONS = new Set(LETTER_OF_SUBJECT.values());
/** No section of a shortlist has more problems. */
const SECTION_SIZE = 20;

/** The subject of the section that these numbers are, as `ofSection` gives them; null where they are none. Judge asks. */
export function sectionOf(labels: readonly (string | null)[]): string | null {
	const [subject] = [...LETTER_OF_SUBJECT].find(([, letter]) => labels[0] === `${letter}1`) ?? [];
	return subject && labels.length === SECTION_SIZE ? subject : null;
}

/** "ISL 2023 G" is G1, G2 and so on. */
function* ofSection(words: Word[]): Generator<PlaceReading> {
	for (const [at, { text: letter }] of words.entries()) {
		if (!SECTIONS.has(letter)) continue;
		const labels = Array.from({ length: SECTION_SIZE }, (_, index) => ({
			label: `${letter}${index + 1}`,
			cost: READ_AS_LABEL
		}));
		for (const reading of withShortYear(words.toSpliced(at, 1), labels)) {
			yield { ...reading, needsWholeName: true, needsShortlist: true };
		}
	}
}

/**
 * The usual ways to say a place: a number that is marked, or stands at the end, is that of a problem, and a letter
 * alone a section.
 */
export function usualReadings(words: Word[]): PlaceReading[] {
	const mark = words.findIndex(({ text }) => text === MARK);
	const plain = withoutMarks(words);
	const marked = mark === -1 ? [] : [...withLabelAt(plain, mark, SIZES)];
	if (marked.length > 0 || plain.length === 0) return marked;
	return [
		...withShortYear(plain, WHOLE_PLACE),
		...SIZES.filter((size) => size <= plain.length).flatMap((size) => [
			...withLabelAt(plain, plain.length - size, [size])
		]),
		...ofSection(plain)
	];
}

/** "ISL 2005 algebra 3" is A3. */
function* withSubjectAt(words: Word[], from: number): Generator<PlaceReading> {
	for (const [subject, letter] of LETTER_OF_SUBJECT) {
		const size = subject.split(' ').length;
		const said = words.slice(from, from + size).map(({ text }) => text);
		const number = words[from + size]?.text ?? '';
		if (said.join(' ') !== subject || !/^\d$/.test(number)) continue;
		const labels = [{ label: letter + number, cost: READ_AS_LABEL }];
		for (const reading of withShortYear(words.toSpliced(from, size + 1), labels)) {
			yield { ...reading, needsWholeName: true, needsShortlist: true };
		}
	}
}

/** Where those name nothing: the number stands before the end, "Putnam B6 1985", or its letter is said in full. */
export function otherReadings(words: Word[]): PlaceReading[] {
	const plain = withoutMarks(words);
	return [...plain.keys()].flatMap((from) => [
		...withLabelAt(plain, from, SIZES),
		...withSubjectAt(plain, from)
	]);
}
