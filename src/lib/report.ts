/** The form for reporting a mistake in a problem, filled in as far as the page knows. Pure. */
import { languageToAsk, problemHref } from './search-params.ts';
import { links, site } from './site.ts';
import type { ProblemSummary } from './vodb-model.ts';

type Reported = Pick<
	ProblemSummary,
	'title' | 'appearance' | 'isDefaultText' | 'statementLanguage'
>;

/** A new issue with the name and the address of the problem; nothing about the reader goes along. */
export function reportHref(problem: Reported): string {
	const address = site.url + problemHref(problem.appearance.slug, languageToAsk(problem));
	const form = new URLSearchParams({
		title: `Mistake in ${problem.title}`,
		body: `${problem.title}\n${address}\n\nWhat is wrong, and what should it say?\n\n`
	});
	return `${links.issues}/new?${form}`;
}
