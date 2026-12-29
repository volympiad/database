import { error } from '@sveltejs/kit';
import { isLanguage, languageToAsk, problemHref } from '#lib/search-params.ts';
import { latexResponse } from '#lib/server/latex-response.ts';
import { toLatex } from '#lib/server/latex.ts';
import { getProblem, getSource } from '#lib/server/vodb.ts';
import type { RequestHandler } from './$types';

/** The text of a problem to copy. It is not in the data of the page, which already has it typeset. */
export const GET: RequestHandler = async ({ params }) => {
	const language = params.language.toLowerCase();
	const [source, problem] = isLanguage(language)
		? await Promise.all([getSource(params.slug, language), getProblem(params.slug, { language })])
		: [null, null];
	if (!source || !problem) error(404, 'Problem not found');
	return latexResponse({
		title: problem.title,
		href: problemHref(problem.appearance.slug, languageToAsk(problem)),
		credits: [problem.attribution],
		latex: toLatex(source)
	});
};
