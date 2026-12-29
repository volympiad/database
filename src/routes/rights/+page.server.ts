import { listSources, whenAvailable } from '#lib/server/vodb.ts';
import type { PageServerLoad } from './$types';

// Rights holders must be able to read this page, and find the contact, whatever state the
// database is in: the table of sources is left out while it is unavailable.
export const load: PageServerLoad = async () => ({ sources: await whenAvailable(listSources()) });
