import { redirect } from '@sveltejs/kit';
import { parseChoice, parseSearch, searchHref } from '#lib/search-params.ts';
import { getProblem } from '#lib/server/vodb.ts';
import type { PageServerLoad } from './$types';

/**
 * The problem chosen from the list, `null` while none is. Like every problem it
 * comes without its answer.
 */
export const load: PageServerLoad = async ({ url }) => {
	const choice = parseChoice(url.searchParams);
	if (!choice) return { chosen: null };

	const search = parseSearch(url.searchParams);
	const language = choice.language ?? search.filters.language;
	const chosen = await getProblem(choice.slug, { language });
	if (!chosen) redirect(307, searchHref(search));
	// an old or second address of the problem: the list knows it by this one
	if (chosen.appearance.slug !== choice.slug) {
		redirect(307, searchHref({ ...search, choice: { ...choice, slug: chosen.appearance.slug } }));
	}
	return { chosen };
};
