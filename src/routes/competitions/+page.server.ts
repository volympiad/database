import { listCompetitions } from '#lib/server/vodb.ts';
import { MAX_QUERY_LENGTH, PARAM } from '#lib/search-params.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => ({
	groups: await listCompetitions(),
	query: (url.searchParams.get(PARAM.q) ?? '').slice(0, MAX_QUERY_LENGTH)
});
