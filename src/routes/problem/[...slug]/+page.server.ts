import { error, redirect } from '@sveltejs/kit';
import type { RevealedAnswer } from '#lib/answer.ts';
import { languageIn } from '#lib/search-params.ts';
import { answerHtml } from '#lib/server/answer-html.ts';
import { plainText } from '#lib/server/plain-text.ts';
import { optionOf } from '#lib/server/statement.ts';
import { getProblem, revealAnswer } from '#lib/server/vodb.ts';
import type { Actions, PageServerLoad } from './$types';

/** Chats show two or three lines. */
const PREVIEW_LETTERS = 240;

/** The problem at this address, its text in the language the address asks for. */
async function problemAt(slug: string, url: URL) {
	const problem = await getProblem(slug, { language: languageIn(url.searchParams) });
	if (!problem) error(404, 'Problem not found');
	return problem;
}

export const load: PageServerLoad = async ({ params, url }) => {
	const problem = await problemAt(params.slug, url);
	// legacy slugs and other spellings resolve to the address of the appearance they name
	if (problem.appearance.slug !== params.slug) {
		redirect(308, `/problem/${problem.appearance.slug}${url.search}`);
	}
	const { title, statementHtml } = problem;
	const text = statementHtml && plainText(statementHtml, PREVIEW_LETTERS);
	return {
		problem,
		preview: {
			title,
			description: text || `A problem of ${problem.appearance.competition.shortName}`
		}
	};
};

export const actions: Actions = {
	/**
	 * The answer key is not part of the page data: it is only sent when the reader asks for it.
	 * The problem is identified by the address, so the request carries nothing to tamper with.
	 */
	reveal: async ({ params, url }) => {
		const problem = await problemAt(params.slug, url);
		const answer = problem.hasAnswer ? await revealAnswer(problem.id) : null;
		const options = answer?.choices ? (problem.statementHtml ?? '') : '';
		const revealed: RevealedAnswer | null = answer && {
			acceptedHtml: answer.accepted.map((accepted) => {
				const option = optionOf(options, accepted);
				return option === null ? answerHtml(accepted) : `(${accepted}) ${option}`;
			}),
			note: answer.note
		};
		return { problemId: problem.id, answer: revealed };
	}
};
