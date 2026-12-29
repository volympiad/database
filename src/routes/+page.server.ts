import { listCompetitions, listFacets, listFeatured, getStats } from '#lib/server/vodb.ts';
import { subjectsOf } from '#lib/subjects.ts';
import { wellKnownOf } from '#lib/well-known.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const today = new Date().toISOString().slice(0, 10);
	const [stats, groups, facets, featured] = await Promise.all([
		getStats(),
		listCompetitions(),
		listFacets(),
		listFeatured(today)
	]);
	return {
		problems: stats.problems,
		competitions: stats.competitions,
		featured,
		wellKnown: wellKnownOf(groups.flatMap(({ competitions }) => competitions)).map(
			({ slug, name, shortName, problemCount }) => ({
				slug,
				name,
				shortName,
				problemCount
			})
		),
		subjects: subjectsOf(facets.topics)
	};
};
