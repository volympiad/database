import { error } from '@sveltejs/kit';
import { contestHref, languageIn } from '#lib/search-params.ts';
import { latexResponse } from '#lib/server/latex-response.ts';
import { listToLatex } from '#lib/server/latex.ts';
import { getContest, getSource } from '#lib/server/vodb.ts';
import { inOrder } from '../../../contest/[...slug]/entries.ts';
import type { RequestHandler } from './$types';

/** All problems of a contest to copy, in the languages its page shows them in. */
export const GET: RequestHandler = async ({ params, url }) => {
	const language = languageIn(url.searchParams);
	const contest = await getContest(params.slug, { language });
	const { numbered, unnumbered } = contest ? inOrder(contest) : { numbered: [], unnumbered: [] };
	const read = await Promise.all(
		[...numbered, ...unnumbered].map(async ({ label, problem }) => {
			const { appearance, statementLanguage, attribution } = problem;
			const source = statementLanguage && (await getSource(appearance.slug, statementLanguage));
			return source ? [{ label, source, attribution }] : [];
		})
	);
	const items = read.flat();
	if (!contest || items.length === 0) error(404, 'Contest not found');
	return latexResponse({
		title: contest.name,
		href: contestHref(contest.slug, language),
		credits: items.map(({ attribution }) => attribution),
		latex: listToLatex(items)
	});
};
