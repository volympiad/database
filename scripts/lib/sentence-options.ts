/**
 * Many options of the AMC papers are sentences typed as one formula,
 * `$\text{She rounds } a \text{ and } b \text{ up.}$`. KaTeX cannot break a line inside `\text{}`, so
 * on a phone such an option runs off the screen. Pure.
 */
import { PROSE_LENGTH, scanProse } from './tex.ts';

/** ASCII punctuation, all of which Markdown lets a backslash escape. */
const MARKDOWN_PUNCTUATION = /[!-/:-@[-`{-~]/g;

/** Mathematics between words: a control space at either end is a space between words. */
function mathBetweenWords(tex: string): string {
	const [, before, body, after] = /^((?:\\ |\s)*)([\s\S]*?)((?:\\ |\s)*)$/.exec(tex)!;
	const space = (around: string) => (around.includes('\\ ') ? ' ' : '');
	return body === '' ? space(before + after) : `${space(before)}$${body}$${space(after)}`;
}

/**
 * The same option with its words as Markdown text and only the mathematics between them as
 * formulas. An option that is not one formula of sentences is returned as it is.
 */
export function unwrapSentence(markdown: string): string {
	const formula = /^\$((?:[^$\\]|\\[\s\S])+)\$$/.exec(markdown.trim());
	const segments = formula && scanProse(formula[1], 1);
	if (!segments || segments.some((segment) => segment.kind === 'break')) return markdown;
	// the words together make a sentence, however often a formula interrupts them
	const words = segments.map((segment) => (segment.kind === 'text' ? segment.value : '')).join('');
	if (words.trim().length < PROSE_LENGTH) return markdown;
	return segments
		.map((segment) => {
			if (segment.kind === 'text') return segment.value.replace(MARKDOWN_PUNCTUATION, '\\$&');
			return segment.kind === 'math' ? mathBetweenWords(segment.tex) : '';
		})
		.join('')
		.trim();
}
