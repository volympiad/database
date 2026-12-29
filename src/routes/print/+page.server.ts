import { redirect } from '@sveltejs/kit';
import { searchName } from '#lib/active-filters.ts';
import { readSearch } from '#lib/asked-search.ts';
import { PARAM, printHref, searchHref } from '#lib/search-params.ts';
import { answerKey } from '#lib/server/answer-key.ts';
import { listFacets, searchProblems, understand } from '#lib/server/vodb.ts';
import { MAX_PAGE_SIZE, type ProblemFilters, type ProblemSummary } from '#lib/vodb-model.ts';
import type { Actions, PageServerLoad } from './$types';

/** How many problems a sheet may have. The most is what it has when nothing is said. */
const SIZES = [20, 50, 100];
const MOST = SIZES.at(-1)!;

const sizeIn = (params: URLSearchParams): number =>
	SIZES.find((size) => String(size) === params.get(PARAM.first)) ?? MOST;

/** The first problems of a search, in the order of its list. */
async function firstProblems(
	filters: ProblemFilters,
	size: number
): Promise<{ total: number | null; problems: ProblemSummary[] }> {
	const problems: ProblemSummary[] = [];
	let cursor: string | null = null;
	let total: number | null = null;
	do {
		const limit = Math.min(size - problems.length, MAX_PAGE_SIZE);
		const page = await searchProblems(filters, { cursor, limit });
		problems.push(...page.items);
		total ??= page.total;
		cursor = page.nextCursor;
	} while (cursor && problems.length < size);
	return { total, problems };
}

/** The sizes to choose from: none for a list that the least of them holds. */
function sizesFor(total: number) {
	const useful = SIZES.filter((_, index) => index === 0 || SIZES[index - 1] < total);
	if (useful.length === 1) return [];
	return useful.map((size) => ({ size, name: size < total ? `First ${size}` : `All ${total}` }));
}

/** What can be printed: the texts that may be shown. */
const withText = (problems: ProblemSummary[]) =>
	problems.filter(({ statementHtml }) => statementHtml !== null);

export const load: PageServerLoad = async ({ request, url }) => {
	const { asked, meaning } = await readSearch(url.searchParams, understand);
	const size = sizeIn(url.searchParams);
	const hrefOf = (first: number) => printHref(asked, first === MOST ? undefined : first);
	const address = hrefOf(size);
	// one address for each sheet, as for each page of the list; without script the answers have one of their own
	if (request.method === 'GET' && address !== `/print${url.search}`) redirect(307, address);

	const [{ total, problems }, facets] = await Promise.all([
		firstProblems(meaning, size),
		listFacets()
	]);
	const sizes = sizesFor(total ?? problems.length);
	return {
		name: searchName(meaning, facets) || 'Problems',
		listHref: searchHref({ filters: asked }),
		address,
		problems: withText(problems),
		total: total ?? problems.length,
		sizes: sizes.map(({ size: first, name }, index) => ({
			name,
			href: hrefOf(first),
			isCurrent: first === size || (index === sizes.length - 1 && size > first)
		}))
	};
};

export const actions: Actions = {
	/** The answers of the sheet, by the places of the problems in it. They are only sent when the reader asks. */
	answers: async ({ url }) => {
		const { meaning } = await readSearch(url.searchParams, understand);
		const { problems } = await firstProblems(meaning, sizeIn(url.searchParams));
		return {
			key: await answerKey(
				withText(problems).map((problem, index) => ({ name: String(index + 1), problem }))
			)
		};
	}
};
