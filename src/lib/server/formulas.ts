/** Finding whole formulas in rendered HTML, where KaTeX nests its spans without end. Pure. */
import type { LanguageCode } from '../vodb-model.ts';

const OPENING = '<span class="katex">';
const SPAN = /<(\/?)span\b[^>]*>/g;

/** `html` in turns: text without a formula (possibly empty), then a formula, and text at the end. */
export function splitFormulas(html: string): string[] {
	const parts: string[] = [];
	let from = 0;
	for (;;) {
		const start = html.indexOf(OPENING, from);
		if (start === -1) return [...parts, html.slice(from)];
		const end = endOfSpan(html, start);
		parts.push(html.slice(from, start), html.slice(start, end));
		from = end;
	}
}

/** Where the span that opens at `start` has closed. */
function endOfSpan(html: string, start: number): number {
	SPAN.lastIndex = start;
	let depth = 0;
	for (let tag = SPAN.exec(html); tag; tag = SPAN.exec(html)) {
		depth += tag[1] ? -1 : 1;
		if (depth === 0) return SPAN.lastIndex;
	}
	return html.length;
}

const ENDING =
	/^(?:[-‑]?[\p{Script=Latin}\p{Script=Cyrillic}]+)?[.,;:!?…)\]}”’»"'،؛؟、。，；：？！）]*/u;
/** What `text` writes on to the end of a formula before it: "-gon", "th", marks that close a phrase. */
export const endingOf = (text: string): string => ENDING.exec(text)![0];
/** The brackets and quotation marks that open right before it. */
const BEGINNING = /[([{“‘«„"'（]+$/u;

/** The letters a reader sees of a formula: without its copy in MathML. */
export const lettersOf = (formula: string): number =>
	formula
		.replace(/<math[\s\S]*?<\/math>/g, '')
		// with the empty characters that KaTeX puts below a fraction or an index
		.replace(/<[^>]+>|\u200b/g, '')
		.trim().length;

/** In letters: fits a line of a phone several times. */
const SHORT = 14;

/** Whether a formula can stand on one line: it is short, or has no place where a line may end. */
const isWhole = (formula: string) =>
	formula.split('class="katex-base"').length === 2 || lettersOf(formula) <= SHORT;

/** The marks that `text` begins with. */
const MARKS = /^[.,;:!?…)]+/;

/** The formula with marks at its end, as if they had been written in it: for the eye, and in MathML. */
const endingWith = (formula: string, marks: string) =>
	formula
		.replace('</mrow><annotation', `<mtext>${marks}</mtext></mrow><annotation`)
		.replace(/(?=(?:<\/span>){3}$)/, marks);

/** Ten thousand texts have "$x$ ." for "$x$.". Not three dots, nor the colon of a ratio "$3$ : $4$". */
const STRAY_SPACE = /^(?! : $) +(?=[.,;:?!](?:[\s)<”"]|$))/;
/** French sets a space before the other marks. */
const STRAY_SPACE_IN_FRENCH = /^ +(?=[.,](?:[\s)<”"]|$))/;

/** Takes away the space between a formula and the mark that ends its sentence or clause. */
export function closeUp(html: string, language: LanguageCode | null): string {
	const stray = language === 'fr' ? STRAY_SPACE_IN_FRENCH : STRAY_SPACE;
	return splitFormulas(html)
		.map((part, index) => (index > 0 && index % 2 === 0 ? part.replace(stray, '') : part))
		.join('');
}

/**
 * Keeps a formula together with what is written on to it, "($x$)," or "$n$-gon": a browser may end the
 * line between the two, and the next one would begin with a full stop. In `vo-tied` no line ends. A
 * long formula has to break, but only between its parts: the last one takes the marks in.
 */
export function tieFormulas(html: string): string {
	const parts = splitFormulas(html);
	for (let index = 1; index < parts.length; index += 2) {
		if (!isWhole(parts[index])) {
			const marks = MARKS.exec(parts[index + 1])?.[0];
			if (marks) {
				parts[index] = endingWith(parts[index], marks);
				parts[index + 1] = parts[index + 1].slice(marks.length);
			}
			continue;
		}
		const beginning = BEGINNING.exec(parts[index - 1])?.[0] ?? '';
		const ending = endingOf(parts[index + 1]);
		if (beginning === '' && ending === '') continue;
		parts[index - 1] = parts[index - 1].slice(0, parts[index - 1].length - beginning.length);
		parts[index] = `<span class="vo-tied">${beginning}${parts[index]}${ending}</span>`;
		parts[index + 1] = parts[index + 1].slice(ending.length);
	}
	return parts.join('');
}
