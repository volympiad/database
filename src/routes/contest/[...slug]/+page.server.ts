import { error, redirect } from '@sveltejs/kit';
import { paperSize } from '#lib/labels.ts';
import { contestHref, languageIn } from '#lib/search-params.ts';
import { answerKey } from '#lib/server/answer-key.ts';
import { getContest } from '#lib/server/vodb.ts';
import { timeText } from '#lib/times.ts';
import type { Actions, PageServerLoad } from './$types';
import { inOrder } from './entries.ts';

/** The contest at this address, its texts in the language the address asks for. */
async function contestAt(slug: string, url: URL) {
	const contest = await getContest(slug, { language: languageIn(url.searchParams) });
	if (!contest) error(404, 'Contest not found');
	return contest;
}

export const load: PageServerLoad = async ({ params, url }) => {
	const contest = await contestAt(params.slug, url);
	if (contest.slug !== params.slug) {
		redirect(308, contestHref(contest.slug, languageIn(url.searchParams)));
	}
	const facts = [paperSize(contest), timeText(contest)];
	return {
		contest,
		preview: { title: contest.name, description: facts.filter(Boolean).join(', ') }
	};
};

export const actions: Actions = {
	/** The answers of its numbered problems. They are not in the data of the page, only sent when the reader asks. */
	answers: async ({ params, url }) => {
		const { numbered } = inOrder(await contestAt(params.slug, url));
		return {
			key: await answerKey(numbered.map(({ label, problem }) => ({ name: label!, problem })))
		};
	}
};
