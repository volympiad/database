import { getStats, whenAvailable } from '#lib/server/vodb.ts';
import type { PageServerLoad } from './$types';

// The page is prose: it is served without its numbers while the database is unavailable.
export const load: PageServerLoad = async () => ({ stats: await whenAvailable(getStats()) });
