/** What the list of results shows of a problem. */
import { answerTypeOf } from '#lib/catalogue/answer-types.ts';
import { excerptOf } from '#lib/server/excerpt.ts';
import { tieFormulas } from '#lib/server/formulas.ts';
import { languageToAsk } from '#lib/search-params.ts';
import type { LanguageCode, ProblemSummary } from '#lib/vodb-model.ts';

export interface ResultRow {
	id: string;
	slug: string;
	title: string;
	/** The name of its kind of answer; `null` when that is not known, or that of every problem in the list. */
	answerType: string | null;
	difficulty: number | null;
	/** The beginning of its text, formulas typeset; `null` when the text is not shown. */
	excerptHtml: string | null;
	language: LanguageCode | null;
	/** To open the text the row shows, see `languageToAsk`. */
	otherLanguage: LanguageCode | undefined;
}

/** The problems of a page as its rows. */
export function resultRows(problems: ProblemSummary[]): ResultRow[] {
	const types = problems.map(({ answerType }) => answerTypeOf(answerType)?.name ?? null);
	const isTelling = new Set(types).size > 1;
	return problems.map((problem, index) => ({
		id: problem.id,
		slug: problem.appearance.slug,
		title: problem.title,
		answerType: isTelling ? types[index] : null,
		difficulty: problem.difficulty,
		excerptHtml: problem.statementHtml && tieFormulas(excerptOf(problem.statementHtml)),
		language: problem.statementLanguage,
		otherLanguage: languageToAsk(problem)
	}));
}
