/** Detects legacy rows whose "statement" must not be displayed. Pure. */
import type { Answer } from '../../src/lib/vodb-model.ts';
import type { Conversion } from './sanitise.ts';
import { CHOICE_LABEL } from './tex.ts';

/**
 * Why a converted statement must not be displayed. The legacy table holds a few rows whose
 * "statement" is something else; they are listed without text (`link_only`) instead.
 *  - `cross_reference`      the row only points at the same problem in another paper
 *  - `answer_in_statement`  the row holds the solution, or otherwise prints the answer key
 *  - `unrenderable_formula` KaTeX rejects a formula, which would show as raw TeX
 */
export type StatementDefect = 'cross_reference' | 'answer_in_statement' | 'unrenderable_formula';

/** A pointer to another paper is one short sentence; a longer text that names a paper is a problem. */
const MAX_POINTER_LENGTH = 240;

/** Contents of every `\boxed{...}` (nested ones included), braces balanced. */
function boxedContents(tex: string): string[] {
	const found: string[] = [];
	for (const match of tex.matchAll(/\\(?:boxed|fbox|framebox)\s*\{/g)) {
		let depth = 1;
		let end = match.index + match[0].length;
		const start = end;
		while (end < tex.length && depth > 0) {
			if (tex[end] === '\\') end++;
			else if (tex[end] === '{') depth++;
			else if (tex[end] === '}') depth--;
			end++;
		}
		found.push(tex.slice(start, end - 1));
	}
	return found;
}

/** Text of a TeX fragment without commands, braces and spacing: `\textbf{(C)}\ 4` gives `(C)4`. */
const plainTex = (tex: string) =>
	tex.replace(/\\[a-zA-Z]+|\\.|[{}\s]/g, '').replace(/^0+(?=\d)/, '');

/** The reason `conversion` must not be displayed, or `null` for a statement that may be. */
export function statementDefect(
	conversion: Pick<Conversion, 'source' | 'texErrors'>,
	answer: Answer | null
): StatementDefect | null {
	const { source } = conversion;

	// "Also refer to the 2007 AMC 10B #25 (same problem)": a pointer, not a problem
	if (
		source.length < MAX_POINTER_LENGTH &&
		!source.includes('[figure]') &&
		/\b(?:19|20)\d{2}\s+(?:AMC|AIME|AHSME|USAMO|USAJMO)\b/i.test(source) &&
		/\b(?:refer to|same problem|also problem|same as problem|this is the link)\b/i.test(source)
	) {
		return 'cross_reference';
	}

	// A boxed answer is how solutions end. No statement boxes a choice label, and none boxes
	// the value of its own key.
	for (const boxed of boxedContents(source)) {
		if ([...boxed.matchAll(CHOICE_LABEL)].length > 0) return 'answer_in_statement';
		if (
			answer &&
			answer.type !== 'select:single' &&
			answer.accepted.some((value) => value !== '' && plainTex(boxed) === plainTex(value))
		) {
			return 'answer_in_statement';
		}
	}

	if (conversion.texErrors > 0) return 'unrenderable_formula';
	return null;
}
