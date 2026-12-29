import { json } from '@sveltejs/kit';
import { getStats, whenAvailable } from '#lib/server/vodb.ts';
import type { RequestHandler } from './$types';

/**
 * Deploy and uptime check: 200 only when a backend is loaded AND holds problems, 503 otherwise.
 * Point the host's health check here so that a release without data never replaces one that
 * has it. The reason for a failure is in the server log, not in the response.
 */
export const GET: RequestHandler = async () => {
	const stats = await whenAvailable(getStats());
	const headers = { 'cache-control': 'no-store' };
	if (!stats) return json({ status: 'unavailable' }, { status: 503, headers });
	if (stats.problems === 0) {
		return json({ status: 'empty', backend: stats.backend, problems: 0 }, { status: 503, headers });
	}
	return json({ status: 'ok', backend: stats.backend, problems: stats.problems }, { headers });
};
