/**
 * The filters of a search in words, each with the same search without it. A search is `asked` for with
 * the words that were typed, and `filters` are all that are in effect, those included that the words were
 * read as: without one of these the others are filters set by hand. Pure.
 */
import { answerKindName, languageName } from './labels.ts';
import { searchHref } from './search-params.ts';
import type { Facets, ProblemFilters } from './vodb-model.ts';

export interface ActiveFilter {
	label: string;
	/** Beside others in a title: "2010–2015" and not "Years 2010–2015". */
	brief?: string;
	/** Slug of the topic, if it is one: its subject has a shape. */
	topic?: string;
	/** How it goes with the one before, where a filter has several values. */
	joint?: 'and' | 'or';
	/** The search without this filter. */
	href: string;
}

/**
 * The search with other values for some of its filters. Those that its words were read as go with the words; when
 * one of these changes, all of them are set by hand from then on.
 */
export function changedHref(
	filters: ProblemFilters,
	asked: ProblemFilters,
	changes: Partial<ProblemFilters>
): string {
	const isByHand = (Object.keys(changes) as (keyof ProblemFilters)[]).every(
		(key) => String(asked[key]) === String(filters[key])
	);
	return searchHref({ filters: { ...(isByHand ? asked : filters), ...changes } });
}

/** The way from problems about any of the topics to those about all of them, and back. */
export function topicSwitch(
	filters: ProblemFilters,
	asked = filters
): { label: string; href: string } | null {
	const count = filters.topics?.length ?? 0;
	if (count < 2) return null;
	return {
		label: filters.everyTopic ? 'Match any topic' : 'Match all topics',
		// the switch goes with the topics
		href: changedHref(filters, asked, {
			topics: filters.topics,
			everyTopic: !filters.everyTopic || undefined
		})
	};
}

/** "2010–2015", "from 2010", "up to 2015", "2010". */
export function rangeLabel(min: number | undefined, max: number | undefined): string {
	if (min === undefined) return `up to ${max}`;
	if (max === undefined) return `from ${min}`;
	return min === max ? String(min) : `${min}–${max}`;
}

export function activeFilters(
	filters: ProblemFilters,
	facets: Pick<Facets, 'competitions' | 'topics'>,
	asked = filters
): ActiveFilter[] {
	const without = (changes: Partial<ProblemFilters>) => changedHref(filters, asked, changes);
	/** One entry per value of a filter that takes several. */
	const each = <K extends 'competitions' | 'topics' | 'answerTypes'>(
		key: K,
		label: (value: NonNullable<ProblemFilters[K]>[number]) => string
	): ActiveFilter[] =>
		(filters[key] ?? []).map((value, index) => ({
			label: label(value),
			...(key === 'topics' ? { topic: value } : {}),
			...(index > 0 ? { joint: key === 'topics' && filters.everyTopic ? 'and' : 'or' } : {}),
			href: without({ [key]: filters[key]?.filter((other) => other !== value) })
		}));

	const { q, yearFrom, yearTo, difficultyMin, difficultyMax, language } = filters;
	return [
		...(q ? [{ label: `“${q}”`, href: without({ q: undefined }) }] : []),
		...each(
			'competitions',
			(slug) => facets.competitions.find((entry) => entry.slug === slug)?.shortName ?? slug
		),
		...each('topics', (slug) => facets.topics.find((entry) => entry.slug === slug)?.name ?? slug),
		...(yearFrom !== undefined || yearTo !== undefined
			? [
					{
						label: `${yearFrom === yearTo ? 'Year' : 'Years'} ${rangeLabel(yearFrom, yearTo)}`,
						brief: rangeLabel(yearFrom, yearTo),
						href: without({ yearFrom: undefined, yearTo: undefined })
					}
				]
			: []),
		...(difficultyMin !== undefined || difficultyMax !== undefined
			? [
					{
						label: `Difficulty ${rangeLabel(difficultyMin, difficultyMax)}`,
						brief: `difficulty ${rangeLabel(difficultyMin, difficultyMax)}`,
						href: without({ difficultyMin: undefined, difficultyMax: undefined })
					}
				]
			: []),
		...each('answerTypes', answerKindName),
		...(language ? [{ label: languageName(language), href: without({ language: undefined }) }] : [])
	];
}

/** What a search is for, as a title: "IMO, Geometry, 1990–1999"; empty when it is for nothing. */
export function searchName(
	filters: ProblemFilters,
	facets: Pick<Facets, 'competitions' | 'topics'>
): string {
	const name = activeFilters(filters, facets)
		.map(({ label, brief }) => brief ?? label)
		.join(', ');
	return name.charAt(0).toUpperCase() + name.slice(1);
}
