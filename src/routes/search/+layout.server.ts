import { listFacets } from '#lib/server/vodb.ts';
import type { LayoutServerLoad } from './$types';

/**
 * What the filters offer is the same for every search and the larger part of the page's data. It
 * is loaded here, where nothing depends on the address, so that it is sent once and not again with
 * every result page.
 */
export const load: LayoutServerLoad = async () => ({ facets: await listFacets() });
