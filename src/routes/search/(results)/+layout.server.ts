import { redirect } from '@sveltejs/kit';
import { readSearch } from '#lib/asked-search.ts';
import { leftOutContest } from '#lib/left-out.ts';
import {
	defaultSort,
	languageToAsk,
	parseChoice,
	parseSearch,
	printHref,
	searchHref,
	serializeSearch
} from '#lib/search-params.ts';
import { seemsContest } from '#lib/server/backends/unknown-contest.ts';
import { getProblem, listOffers, searchProblems, understand } from '#lib/server/vodb.ts';
import type { Page, ProblemSummary } from '#lib/vodb-model.ts';
import type { LayoutServerLoad } from './$types';
import { offerLinks } from './offer-links.ts';
import { resultRows } from './result-row.ts';
import { correctionOf, widerSearch } from './searches-instead.ts';

const NOTHING: Page<ProblemSummary> = {
	items: [],
	cursor: null,
	nextCursor: null,
	prevCursor: null,
	total: 0,
	start: 0,
	isClosest: false
};

/**
 * One page of the list. It is loaded here and not with the page, so that choosing a problem from
 * it (`+page.server.ts`) neither searches again nor sends the list again. For that this load must
 * not depend on the parameters of the choice, which it reads only to keep them in an address.
 */
export const load: LayoutServerLoad = async ({ url, untrack }) => {
	const { cursor } = parseSearch(url.searchParams);
	const { asked, meaning: filters } = await readSearch(url.searchParams, understand);
	const choice = untrack(() => parseChoice(url.searchParams));

	// One canonical URL per result page: a submitted form carries every empty field and the filters
	// that its words were read as, and hand-written URLs may carry junk. Send them all to the clean form.
	const address = untrack(() => url.searchParams.toString());
	if (serializeSearch({ filters: asked, cursor, choice }) !== address) {
		redirect(307, searchHref({ filters: asked, cursor, choice }));
	}

	// of the words only those are left here that no name was found in
	const words = filters.q ?? '';
	const leftOut = leftOutContest(words);
	const [found, offers] = leftOut
		? [NOTHING, []]
		: await Promise.all([
				searchProblems(filters, { cursor }),
				cursor === null ? listOffers(asked) : []
			]);
	// problems with a few words of the name of a contest are no answer
	const isUnknownContest = (found.isClosest || found.total === 0) && seemsContest(words);
	const page = isUnknownContest ? NOTHING : found;

	// The same goes for the page within the list. A cursor that is malformed, stale, past the end
	// or from another sort order is answered with the first page; a "previous" cursor names a
	// page that also has a forward address. Either way the reader is sent to the page's one
	// address rather than shown it under a second one.
	if (cursor !== page.cursor)
		redirect(307, searchHref({ filters: asked, cursor: page.cursor, choice }));

	const first = page.items.at(0);
	const [correction, wider] = await Promise.all([
		cursor === null && !leftOut ? correctionOf(asked, page) : null,
		first || leftOut ? null : widerSearch(asked, filters)
	]);
	return {
		/** What was typed, and the filters set by hand; the address says these. */
		asked,
		/** With the filters that the words are read as. */
		filters,
		cursor,
		sort: filters.sort ?? defaultSort(filters),
		rows: resultRows(page.items),
		/** What stands beside the list until the reader chooses. */
		first:
			first &&
			(await getProblem(first.appearance.slug, {
				language: languageToAsk(first)
			})),
		total: page.total,
		/** No problem has all the words; these have most of them. */
		isClosest: page.isClosest,
		/** The words are the name of a contest that is not in the library. */
		isUnknownContest,
		/** The words name this contest, of which the library holds nothing. */
		leftOut,
		start: page.start,
		offers: offerLinks(offers, filters),
		correction,
		wider,
		nextHref: page.nextCursor && searchHref({ filters: asked, cursor: page.nextCursor }),
		prevHref: page.prevCursor && searchHref({ filters: asked, cursor: page.prevCursor }),
		firstHref: searchHref({ filters: asked }),
		/** The first problems of the list in full, for a sheet. */
		printHref: printHref(asked)
	};
};
