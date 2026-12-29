/** What people call the papers of a contest. Pure. */
import { wordsOfName } from './place-readings.ts';

export interface NamedPaper {
	slug: string;
	competition: string;
	year: number | null;
	/** What names it within its competition, in every spelling: `2018 A`, `2010 Number Theory`. */
	names: string[];
}

/**
 * What people call a paper within its competition: "2026/27 Spring", the same after the year in which the season ends, and
 * the end of its slug, which says it in short. But "fall 2026" is the fall in which a season begins: by the year of its
 * end, as slugs count, a fall round is only called without that word.
 */
export function namesInCompetition(name: string, year: number | null, slugEnd: string): string[] {
	const season = /^(\d{4})\/\d\d(?: (Fall))?(?= |$)/.exec(name);
	if (!season) return [name, slugEnd];
	const [said, begin, fall] = season;
	const rest = name.slice(said.length);
	return fall
		? [name, `${begin} ${fall}${rest}`, `${year}${rest}`]
		: [name, `${year}${rest}`, slugEnd];
}

export interface PaperName {
	words: string[];
	/** Whether "2" stands for the "II" that is printed. */
	isInDigits: boolean;
}

const ROMAN = new Map([
	['i', '1'],
	['ii', '2'],
	['iii', '3']
]);

/** The AIME II is "AIME 2" as well; but "AIME 2012 2" is a problem first. */
export function namesInDigits(names: string[][]): PaperName[] {
	const asPrinted = names.map((words) => ({ words, isInDigits: false }));
	const inDigits = names
		.filter((words) => words.some((word) => ROMAN.has(word)))
		.map((words) => ({
			words: words.map((word) => ROMAN.get(word) ?? word),
			isInDigits: true
		}));
	return [...asPrinted, ...inDigits];
}

/**
 * The names of the papers one contest set in one year. Where it was set again in the fall, people call the usual one
 * that of the spring.
 */
export function namesInYear(papers: NamedPaper[]): string[][][] {
	const all = papers.map(({ names }) => names.map(wordsOfName));
	const isOf = (season: string) => (names: string[][]) =>
		names.some((words) => words.includes(season));
	if (!all.some(isOf('fall')) || all.some(isOf('spring'))) return all;
	return all.map((names) =>
		isOf('fall')(names) ? names : [...names, ...names.map((words) => [...words, 'spring'])]
	);
}
