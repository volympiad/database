/**
 * What a query may have meant to spell: "pigenhole" is a letter away from "pigeonhole", "isoceles" from
 * "isosceles". Its words are put right to those of names and of the texts. Pure.
 */
import type { ProblemFilters } from '../../vodb-model.ts';

/** A shorter word is a letter away from too many others. */
const MIN_LETTERS = 5;
/** From here on two letters may be wrong. */
const LONG = 8;

/**
 * How many letters have to be put in, left out, changed or swapped with the next to make one word of
 * the other; `limit + 1` for any number above the limit.
 */
export function distance(a: string, b: string, limit: number): number {
	if (Math.abs(a.length - b.length) > limit) return limit + 1;
	let [before, last] = [[] as number[], Array.from({ length: b.length + 1 }, (_, at) => at)];
	for (let i = 1; i <= a.length; i++) {
		const row = [i];
		for (let j = 1; j <= b.length; j++) {
			const change = last[j - 1] + Number(a[i - 1] !== b[j - 1]);
			const isSwap = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
			row[j] = Math.min(last[j] + 1, row[j - 1] + 1, change, isSwap ? before[j - 2] + 1 : Infinity);
		}
		if (Math.min(...row) > limit) return limit + 1;
		[before, last] = [last, row];
	}
	return Math.min(last[b.length], limit + 1);
}

/** Whether one letter makes one word of the other. */
export const isNear = (a: string, b: string): boolean => a !== b && distance(a, b, 1) === 1;

/** Puts the words of a query right; `null` when there is nothing to put right. */
export type Correct = (query: string) => string | null;

/** Prepares the words, the most important ones first. */
export function createSpelling(names: string[][], others: readonly string[] = []): Correct {
	const words = [...new Set([...names.flat(), ...others])].filter(
		(word) => word.length >= MIN_LETTERS
	);
	const known = new Set(words);

	/** The nearest known word; `null` for one that is known, or like none. */
	function corrected(word: string): string | null {
		if (word.length < MIN_LETTERS || known.has(word)) return null;
		let [best, least]: [string | null, number] = [null, word.length >= LONG ? 3 : 2];
		for (const other of words) {
			const steps = distance(word, other, least - 1);
			if (steps < least) [best, least] = [other, steps];
		}
		return best;
	}

	return (query) => {
		let isChanged = false;
		const next = query.replace(/\p{L}+/gu, (word) => {
			const right = corrected(word.toLowerCase());
			if (right === null) return word;
			isChanged = true;
			return right;
		});
		return isChanged ? next : null;
	};
}

/** A search that finds more than this was not misspelled. */
const FEW = 200;
/** How many times as many another spelling has to find: a rare word is near to a common one, too. */
const MANY_MORE = 10;

export interface Meant {
	q: string;
	/** How many problems it finds. */
	total: number;
}

/**
 * "Did you mean": the search with its words put right, where these find many more problems than the `total`
 * it finds as it was typed. `countOf` tells how many problems have all that a search asks for.
 */
export async function didYouMean(
	{ q }: Pick<ProblemFilters, 'q'>,
	total: number,
	correct: (q: string) => string | null | Promise<string | null>,
	countOf: (q: string) => Promise<number>
): Promise<Meant | null> {
	const right = q === undefined || total > FEW ? null : await correct(q);
	if (right === null) return null;
	const found = await countOf(right);
	return found > 0 && found >= MANY_MORE * total ? { q: right, total: found } : null;
}
