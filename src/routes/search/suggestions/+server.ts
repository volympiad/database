import { json } from '@sveltejs/kit';
import { readSearch } from '#lib/asked-search.ts';
import { parseSearch } from '#lib/search-params.ts';
import { suggest, understand } from '#lib/server/vodb.ts';
import type { RequestHandler } from './$types';

/** How the query of a search may go on, for the search field. It is sent the whole form around it. */
export const GET: RequestHandler = async ({ url, setHeaders }) => {
	const { q } = parseSearch(url.searchParams).filters;
	if (q === undefined) return json([]);
	const { asked } = await readSearch(url.searchParams, understand);
	setHeaders({ 'cache-control': 'public, max-age=300' });
	return json(await suggest(q, { ...asked, q: undefined }));
};
