/** Which of the two names of a contest to say, so that nothing is said twice. Pure. */
import { contestWord, nameWords } from './name-words.ts';
import type { Competition } from './vodb-model.ts';

type Named = Pick<Competition, 'name' | 'shortName'>;

const plainWords = (name: string): string[] => nameWords(name).map(contestWord);

/**
 * The short name beside the one in full: "AIME". `null` where it is but a part of that, "Five Sheep Cup" or
 * "China MO" of the "China Mathematical Olympiad".
 */
export function shortNameBeside({ name, shortName }: Named): string | null {
	const said = new Set(plainWords(name));
	const words = plainWords(shortName).flatMap((word) =>
		word === 'mo' ? ['math', 'olympiad'] : word
	);
	return words.every((word) => said.has(word)) ? null : shortName;
}

/** The name in full below the short one; `undefined` where only a "Mathematics" for a "Math" is new in it. */
export const fullNameBelow = ({ name, shortName }: Named): string | undefined =>
	plainWords(name).join(' ') === plainWords(shortName).join(' ') ? undefined : name;
