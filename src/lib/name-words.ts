/** The words of a name, so that every usual way of writing it gives the same ones. Pure. */

/**
 * Lower case without accents, letters apart from digits, no punctuation: "AMC10" and "AMC 10" are
 * the same words, "Kurschak" and "Kürschák" too. `vodb.name_words()` of the schema does the same
 * but for the accents.
 */
export const nameWords = (text: string): string[] =>
	text
		.normalize('NFD')
		.replace(/\p{Mn}/gu, '')
		.toLowerCase()
		.match(/\p{L}+|\p{N}+/gu) ?? [];

/** Whether a word is a year that a contest can have been in, from 1800 on. */
export const isYear = (word: string): boolean => /^(?:1[89]|20)\d\d$/.test(word);

/** What people write for one another in the name of a contest. */
const ALIKE = new Map([
	['maths', 'math'],
	['mathematics', 'math'],
	['mathematical', 'math'],
	['contest', 'competition'],
	['contests', 'competition'],
	['competitions', 'competition']
]);

/** A word of the name of a contest, the same for all that are written for one another. */
export const contestWord = (word: string): string => ALIKE.get(word) ?? word;
