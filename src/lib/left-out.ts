/** Well-known contests of which the library holds nothing, so that who looks for one is told so. Pure. */
import { contestWord, isYear, nameWords } from './name-words.ts';

/** What a page calls it, and how a search for it begins, in the words of `contestWord`. */
const LEFT_OUT: [name: string, beginning: RegExp][] = [
	['MATHCOUNTS', /^math ?counts?\b/],
	['MOEMS', /^moems\b/],
	['Math Prize for Girls', /^math prize\b/],
	['Mu Alpha Theta', /^mu alpha theta\b/],
	['The Canadian Mathematical Olympiad', /^canad(?:a|ian) (?:math olympiad|mo)\b/],
	['The Canadian Open Mathematics Challenge', /^(?:comc|canadian open)\b/],
	['The Australian Mathematical Olympiad', /^australian? (?:math olympiad|mo)\b/],
	['The Japan Mathematical Olympiad', /^japan(?:ese)? (?:math olympiad|mo)\b/]
];

/**
 * The contest that a search names, with a year or without. `words` are those in which no name was found: a contest
 * that the library gets one day is not among them, whatever stands here.
 */
export function leftOutContest(words: string): string | null {
	const typed = nameWords(words)
		.filter((word) => !isYear(word))
		.map(contestWord)
		.join(' ');
	return LEFT_OUT.find(([, beginning]) => beginning.test(typed))?.[0] ?? null;
}
