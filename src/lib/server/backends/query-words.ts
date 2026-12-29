/**
 * A search said in words, the other way around from `query-reading.ts`: what is suggested or offered
 * stands in the search field as if it had been typed, and the next thing typed takes its place. Pure.
 */
import { effective, isSameSearch } from '../../asked-search.ts';
import type { ProblemFilters } from '../../vodb-model.ts';
import type { DirectoryEntries } from './directory.ts';
import { understood, withReading, type QueryReading, type ReadQuery } from './query-reading.ts';
import { asOneTopic } from './topic-names.ts';

/** The year that is all a query says, which may have been meant as a number; else `null`. */
export const yearAlone = ({ competitions, topics, years, rest }: QueryReading): number | null =>
	competitions.length + topics.length === 0 && rest === '' && years?.first === years?.last
		? (years?.first ?? null)
		: null;

/** The names in a reading, in the order they are said: contests, years, topics. */
export type NamesOf = (reading: QueryReading) => string[];

function sayYears({ years }: QueryReading): string[] {
	if (!years) return [];
	const { first, last } = years;
	if (first === null) return [`before ${last! + 1}`];
	if (last === null) return [`since ${first}`];
	return [first === last ? `${first}` : `${first}–${last}`];
}

export function createNamesOf({
	competitions,
	topics
}: Pick<DirectoryEntries, 'competitions' | 'topics'>): NamesOf {
	const nameOfCompetition = new Map(competitions.map(({ slug, shortName }) => [slug, shortName]));
	const nameOfTopic = new Map(topics.map(({ slug, name }) => [slug, name]));
	/** Several that one word means have one name. */
	const topicsIn = ({ topics, everyTopic }: QueryReading): string[] =>
		topics.length > 1 && !everyTopic ? [asOneTopic(topics)] : topics;
	return (reading) => [
		...reading.competitions.map((slug) => nameOfCompetition.get(slug) ?? slug),
		...sayYears(reading),
		...topicsIn(reading).map((slug) => nameOfTopic.get(slug) ?? slug)
	];
}

/**
 * The search a reading leads to beside these filters: as a query of names where that is understood as
 * just this, else as filters.
 */
export function inWords(
	beside: ProblemFilters,
	reading: QueryReading,
	namesOf: NamesOf,
	read: ReadQuery
): ProblemFilters {
	const asFilters = withReading({ ...beside, q: undefined }, reading);
	const typed = { ...beside, q: [...namesOf(reading), reading.rest].filter(Boolean).join(' ') };
	const meaning = understood(typed, read);
	return isSameSearch(meaning, asFilters) ? effective(typed, meaning) : asFilters;
}
