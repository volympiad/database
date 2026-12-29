/**
 * The text of a problem as LaTeX, to be pasted into a document. It is kept as Markdown with TeX in
 * it, so only what stands between the formulas is rewritten; the formulas stay as they are. Pure.
 */
import type { StatementSource } from '../vodb-model.ts';

const FENCE = /^```.*\n([^]*?)\n```$/;
const CODE = /^`([^`\n]+)`$/;
/** What nothing in it is rewritten of: a block of code, a formula, code within a line. */
const VERBATIM =
	/^```.*\n[^]*?\n```$|\$\$[^]+?\$\$|\\\[[^]+?\\\]|\\\([^]+?\\\)|\\begin\{(\w+\*?)\}[^]+?\\end\{\1\}|(?<!\\)\$(?:\\.|[^$\\])+\$|(?<!`)`[^`\n]+`(?!`)/gm;

/** Around the number of a finished piece while the text about it is rewritten: no source holds them. */
const [OPEN, CLOSE] = ['\uE000', '\uE001'];
const PIECE = new RegExp(`${OPEN}(\\d+)${CLOSE}`, 'g');

const ITEM = String.raw`(?:[-*]|\d+[.)])`;
/** Items one below the other; the lines after an item belong to it up to an empty one. */
const LIST = new RegExp(`(?:^${ITEM} .*(?:\\n(?!${ITEM} |\\n).+)*\\n*)+`, 'gm');
const QUOTE = /(?:^>.*(?:\n|$))+/gm;
/** A line of cells, the line that says how they are set, and the other lines. */
const TABLE = /^\|.*\|[ \t]*\n\|[-:| \t]+\|[ \t]*(?:\n\|.*\|[ \t]*)*$/gm;

/** Within a paragraph, and not the stars of "3 * 6" or of a formula that is named (*). */
const BOLD = /\*\*(?![\s)])((?:[^\n]|\n(?!\n))+?)(?<!\s)\*\*/g;
const ITALIC = /(?<![\\*])\*(?![\s)*])((?:[^*\n]|\n(?!\n))+?)(?<![\s\\(])\*/g;

const TAGS = new Map([
	['sup', 'textsuperscript'],
	['sub', 'textsubscript'],
	['u', 'underline'],
	['tt', 'texttt']
]);
const TAG = new RegExp(`<(${[...TAGS.keys()].join('|')})>([^]*?)</\\1>`, 'g');
const BREAK = /\s*<br ?\/?>\s*/g;

const CODE_SIGNS = new Map([
	['\\', '\\textbackslash{}'],
	['~', '\\textasciitilde{}'],
	['^', '\\textasciicircum{}']
]);
const codeToLatex = (code: string): string =>
	`\\texttt{${code.replace(/[\\~^{}$&#%_]/g, (sign) => CODE_SIGNS.get(sign) ?? `\\${sign}`)}}`;

function listOf(source: string): string {
	const kind = /^\d/.test(source) ? 'enumerate' : 'itemize';
	const items = source.trimEnd().replace(new RegExp(`^${ITEM} `, 'gm'), '  \\item ');
	// what follows the list begins where it did
	const [rest] = source.match(/\n*$/)!;
	return `\\begin{${kind}}\n${items}\n\\end{${kind}}${rest}`;
}

const quoteOf = (source: string): string =>
	`\\begin{quote}\n${source.trimEnd().replace(/^> ?/gm, '')}\n\\end{quote}\n`;

/** Lines end with `\\`; LaTeX allows none before a paragraph or after it. */
const breakLines = (text: string): string =>
	text
		.replace(/(?:\s*<br ?\/?>){2,}\s*/g, '\n\n')
		.replace(/(^|\n[ \t]*\n)\s*<br ?\/?>\s*/g, '$1')
		.replace(/\s*<br ?\/?>[ \t]*(?=\n[ \t]*\n|\s*$)/g, '')
		// a bracket right after it would be read as a length
		.replace(/\s*<br ?\/?>\s*(?=\[)/g, ' \\\\{}\n')
		.replace(BREAK, ' \\\\\n');

/** What stands within a line. */
const wordsToLatex = (text: string): string =>
	text
		.replace(/!\[[^\]]*\]\(figure:[^)]*\)/g, '[figure]')
		.replace(BOLD, '\\textbf{$1}')
		.replace(ITALIC, '\\textit{$1}')
		.replace(TAG, (_, tag: string, words: string) => `\\${TAGS.get(tag)}{${words}}`)
		// escapes that only Markdown needs, then the characters that only LaTeX reads
		.replace(/\\([*>|~-])/g, '$1')
		.replace(/(?<!\\)[%&#_]/g, '\\$&');

function cellToLatex(cell: string): string {
	const lines = wordsToLatex(cell.trim()).split(BREAK);
	return lines.length > 1 ? `\\shortstack{${lines.join(' \\\\ ')}}` : lines[0];
}

function tableOf(source: string): string {
	const [head, rule, ...rows] = source.split('\n').map((line) =>
		line
			.trim()
			.slice(1, -1)
			.split(/(?<!\\)\|/)
			.map((cell) => cell.trim())
	);
	const columns = rule.map((dashes) =>
		dashes.endsWith(':') ? (dashes.startsWith(':') ? 'c' : 'r') : 'l'
	);
	// a table without a head has an empty one in Markdown
	const lines = (head.some(Boolean) ? [head, ...rows] : rows).map(
		(cells) => `  ${cells.map(cellToLatex).join(' & ')} \\\\ \\hline`
	);
	return `\\begin{tabular}{|${columns.join('|')}|}\n  \\hline\n${lines.join('\n')}\n\\end{tabular}`;
}

export function toLatex({ body, options }: StatementSource): string {
	const pieces: string[] = [];
	const keep = (piece: string): string => `${OPEN}${pieces.push(piece) - 1}${CLOSE}`;
	const putBack = (text: string): string =>
		text.replace(PIECE, (_, index: string) => putBack(pieces[Number(index)]));

	const marked = body
		.trim()
		.replace(VERBATIM, (source) => {
			const [, block] = FENCE.exec(source) ?? [];
			if (block !== undefined) return keep(`\\begin{verbatim}\n${block}\n\\end{verbatim}`);
			const [, code] = CODE.exec(source) ?? [];
			return keep(code === undefined ? source : codeToLatex(code));
		})
		.replace(TABLE, (source) => keep(tableOf(source)))
		.replace(QUOTE, quoteOf)
		.replace(LIST, listOf);
	const text = putBack(breakLines(wordsToLatex(marked)));
	// labels alone say nothing, as on the page
	if (options.every((option) => option.body === null)) return text;
	const choices = options.map(({ label, body: choice }) =>
		`\\textbf{(${label})} ${choice === null ? '' : toLatex({ body: choice, options: [] })}`.trimEnd()
	);
	return `${text}\n\n${choices.join(' \\qquad ')}`;
}

/** The problems of a contest as a list, each at its number as printed: "7" or "B2". */
export function listToLatex(items: { label: string | null; source: StatementSource }[]): string {
	const lines = items.map(({ label, source }) => {
		const text = toLatex(source);
		// a bracket right after `\item` would be read as its label
		const mark = label === null ? (text.startsWith('[') ? '{}' : '') : `[${label}.]`;
		return `\\item${mark} ${text}`;
	});
	return `\\begin{enumerate}\n${lines.join('\n\n')}\n\\end{enumerate}`;
}
