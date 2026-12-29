/** Other searches that a search may lead to. Only what finds something is offered. */
import { searchHref } from '#lib/search-params.ts';
import { didYouMean, searchProblems, understand } from '#lib/server/vodb.ts';
import type { Page, ProblemFilters, ProblemSummary } from '#lib/vodb-model.ts';

export interface SearchInstead {
	href: string;
	words: string;
	/** How many problems it finds. */
	total: number;
}

/** "Did you mean": the words put right, with the filters that were set by hand. */
export async function correctionOf(
	asked: ProblemFilters,
	{ isClosest, total }: Page<ProblemSummary>
): Promise<SearchInstead | null> {
	const meant = await didYouMean(asked, isClosest ? 0 : (total ?? 0));
	return (
		meant && {
			href: searchHref({ filters: { ...asked, q: meant.q } }),
			words: meant.q,
			total: meant.total
		}
	);
}

/**
 * For a search that finds nothing: its words without the filters set by hand, else what is left of the words
 * without the contest, topic or year in them. `asked` is the search as it was typed, `meaning` what it was
 * understood as.
 */
export async function widerSearch(
	{ q: typed, ...byHand }: ProblemFilters,
	meaning: ProblemFilters
): Promise<SearchInstead | null> {
	if (typed === undefined) return null;
	const isFiltered = Object.keys(byHand).some((key) => key !== 'sort');
	const isRead = meaning.q !== undefined && meaning.q !== typed;
	for (const words of [...(isFiltered ? [typed] : []), ...(isRead ? [meaning.q!] : [])]) {
		const { total } = await searchProblems(await understand({ q: words }), { limit: 1 });
		if (total) return { href: searchHref({ filters: { q: words } }), words, total };
	}
	return null;
}
