/** Which aliases of the registry (`vodb.collection_aliases`) are names of a contest that somebody might type. Pure. */
import { nameWords } from '../../name-words.ts';

/**
 * Whether an alias is one as it stands. Most are the spellings of one data set: paths, tags, patterns, and titles
 * with the year of one edition.
 */
export const isTypedName = (alias: string): boolean =>
	/^[\p{L}\p{M}\p{N} .,'’&–—-]+$/u.test(alias) &&
	/\p{L}/u.test(alias) &&
	!/\d{4}|\.(?:csv|json|pdf|txt)$/i.test(alias);

/** A name of a contest, by its slug. */
export interface ContestName {
	contest: string;
	name: string;
}

/** "russia|ARMO", as a data set has it that files its contests by country. "russia|Euler" is a word, and no code. */
const CODE_OF_COUNTRY = /^[a-z-]+\|(\p{Lu}\p{L}*\p{Lu}[\p{L}\p{N}-]*)$/u;

/** The codes behind a country that mean one contest only: ARMO does, and "IMO-TST" is one of every country. */
export function codesOf(
	aliases: readonly { contest: string; alias: string }[],
	known: readonly ContestName[]
): ContestName[] {
	const keyOf = (name: string) => nameWords(name).join(' ');
	const codes = aliases.flatMap(({ contest, alias }): ContestName[] => {
		const name = CODE_OF_COUNTRY.exec(alias)?.[1];
		return name ? [{ contest, name }] : [];
	});
	const byKey = Map.groupBy([...known, ...codes], ({ name }) => keyOf(name));
	const isCalled = new Set(known.map(({ name }) => keyOf(name)));
	return codes.filter(({ contest, name }) => {
		const key = keyOf(name);
		return !isCalled.has(key) && byKey.get(key)!.every((other) => other.contest === contest);
	});
}
