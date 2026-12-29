/**
 * Slugs of the contests most visitors have heard of, best known first. The home page and the
 * list of competitions begin with them, the problems of the day come from them, and so do the first ones
 * in the sort order `known`; those a database does not hold are left out.
 */
export const WELL_KNOWN_COMPETITIONS = [
	'imo',
	'usamo',
	'putnam',
	'aime',
	'isl',
	'amc12',
	'amc10',
	'amc8',
	'hmmt-feb',
	'apmo',
	'balticway',
	'tot'
];

/** Those of `competitions` that are well known, best known first. */
export function wellKnownOf<T extends { slug: string }>(competitions: readonly T[]): T[] {
	const held = new Map(competitions.map((entry) => [entry.slug, entry]));
	return WELL_KNOWN_COMPETITIONS.flatMap((slug) => held.get(slug) ?? []);
}
