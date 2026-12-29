/** An answer as the key prints it, to HTML: keys are stored as text with TeX in it. Pure. */
import katex from 'katex';

const escapeHtml = (text: string) =>
	text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** `$$...$$`, `$...$`, `\(...\)` and `\[...\]`; `\$` is a dollar sign and opens nothing. */
const FORMULA =
	/(?<!\\)\$\$([\s\S]+?)\$\$|(?<!\\)\$((?:[^$\\]|\\[\s\S])+)\$|\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]/g;

/** What makes a text without delimiters a formula: a command, a power or an index ... */
const TEX = /\\[a-zA-Z]|[\^_]/;
/** ... unless it is a sentence, which has words outside its commands; `mx` and `BC` are products. */
const WORD = /\p{Ll}{3}|(?<!\p{L})(?:if|in|is|of|or)(?!\p{L})/u;
const isSentence = (text: string) =>
	WORD.test(text.replace(/\\(?:text|mathrm|operatorname|begin|end)\s*\{[^}]*\}|\\[a-zA-Z]+/g, ' '));

/** Used by keys, unknown to KaTeX. */
const MACROS = { '\\mbox': '\\text{#1}' };

/**
 * One formula, inline whatever its delimiters. What KaTeX rejects is shown as its source: a key
 * that cannot be typeset is still the key.
 */
function formula(tex: string): string {
	try {
		return katex.renderToString(tex, {
			strict: 'ignore',
			trust: false,
			throwOnError: true,
			macros: { ...MACROS }
		});
	} catch (cause) {
		if (!(cause instanceof katex.ParseError)) throw cause;
		return `<code>${escapeHtml(tex)}</code>`;
	}
}

const prose = (text: string) => escapeHtml(text.replace(/\\\$/g, '$'));

export function answerHtml(answer: string): string {
	const formulas = [...answer.matchAll(FORMULA)];
	if (formulas.length === 0) {
		return TEX.test(answer) && !isSentence(answer) ? formula(answer) : prose(answer);
	}
	let html = '';
	let end = 0;
	for (const match of formulas) {
		html += prose(answer.slice(end, match.index));
		html += formula(match.slice(1).find((tex) => tex !== undefined)!);
		end = match.index + match[0].length;
	}
	return html + prose(answer.slice(end));
}
