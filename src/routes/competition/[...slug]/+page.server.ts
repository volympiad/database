import { error, redirect } from '@sveltejs/kit';
import { searchHref } from '#lib/search-params.ts';
import { getCompetition } from '#lib/server/vodb.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const competition = await getCompetition(params.slug);
	if (!competition) error(404, 'Contest not found');
	if (competition.slug !== params.slug) redirect(308, `/competition/${competition.slug}`);
	// a collection without papers has nothing to browse by year
	if (competition.editions.length === 0) {
		redirect(307, searchHref({ filters: { competitions: [competition.slug] } }));
	}
	return { competition };
};
