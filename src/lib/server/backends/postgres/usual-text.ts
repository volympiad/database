/**
 * The text of a problem that is shown when no language is asked for: the one in the language of the
 * site, because more of its readers can read it than the original, else the schema's default. The
 * rule is here twice, for texts in memory and for rows of `vodb.problem_texts` (alias `t`).
 */
import { SITE_LANGUAGE, type LanguageCode } from '../../../vodb-model.ts';
import type { Sql } from './connection.ts';

export interface TextState {
	/** Lower case. */
	language: LanguageCode;
	isDisplayable: boolean;
	/** No defect is known that keeps a reader from solving the problem with it. */
	isUsable: boolean;
	/** The one the schema elects: the original, else what stands best for it. */
	isDefault: boolean;
}

/** `texts` are all texts of one problem, never none. */
export const usualText = <T extends TextState>(texts: T[]): T =>
	texts.find((text) => text.language === SITE_LANGUAGE && text.isDisplayable && text.isUsable) ??
	texts.find((text) => text.isDefault) ??
	texts[0];

/** Sorts the usual text of a problem first; for `order by`. */
export const usualFirst = (sql: Sql) => sql`
	(lower(t.language) = ${SITE_LANGUAGE} and t.is_displayable and t.is_usable) desc, t.is_default desc`;
