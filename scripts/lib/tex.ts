/**
 * TeX of the AoPS wiki to HTML: the repairs its formulas need before KaTeX accepts them, the
 * rules that let a line of answer options wrap on a narrow screen, and the rendering itself.
 * Pure: a formula in, markup out.
 */
import katex from 'katex';

/** Commands the wiki's formulas use and KaTeX does not know, in terms of ones it does. */
const KATEX_MACROS = {
	'\\textdollar': '\\$',
	'\\dollar': '\\$',
	'\\overarc': '\\overset{\\Large\\frown}{#1}',
	'\\textsc': '\\text{#1}',
	'\\emph': '\\textit{#1}',
	'\\bold': '\\mathbf{#1}',
	'\\textdegree': '{}^\\circ',
	'\\degree': '{}^\\circ',
	'\\hdots': '\\ldots',
	'\\lvertneqq': '\\lneqq',
	'\\mathdollar': '\\$',
	'\\cent': '\\text{¢}',
	'\\cents': '\\text{¢}',
	'\\mbox': '\\text{#1}'
};

/**
 * KaTeX has no `tabular`. Its cells are text mode, so plain words are wrapped in `\text{}` on the
 * way to an `array`; layout commands KaTeX does not know are dropped.
 */
function tabularToArray(tex: string): string {
	if (!tex.includes('\\begin{tabular}')) return tex;
	return tex
		.replace(/\\begingroup|\\endgroup|\\renewcommand\{[^}]*\}\{[^}]*\}/g, '')
		.replace(/\\multicolumn\{\d+\}\{[^}]*\}\{\}\s*(\\\\)?/g, '')
		.replace(
			/\\begin\{tabular\}(?:\[[tbc]\])?(\{[^}]*\})([\s\S]*?)\\end\{tabular\}/g,
			(_, spec: string, body: string) => {
				const rows = body
					.split('\\\\')
					.map((row) =>
						row.replace(
							/(\\[a-zA-Z]+(?:\{[^{}]*\})*)|([A-Za-z][A-Za-z' ]*[A-Za-z]|[A-Za-z])/g,
							(_match, command: string | undefined, words: string) => command ?? `\\text{${words}}`
						)
					);
				return `\\begin{array}${spec}${rows.join('\\\\')}\\end{array}`;
			}
		);
}

/** A parenthesised answer label: `(A)`, `\textbf{(B) }`, `(\mathrm {C})`. Group 1 is the letter. */
export const CHOICE_LABEL = /\(\s*(?:\\[a-zA-Z]+\s*\{?\s*)?([A-E])\s*\}?\s*\)/g;

/** Distinct labels that make a formula a list of options; one or two may be points of a figure. */
const MIN_CHOICES = 3;

/** `true` for the line of a multiple choice problem that lists its options. */
export function isChoiceLine(tex: string): boolean {
	return new Set([...tex.matchAll(CHOICE_LABEL)].map((match) => match[1])).size >= MIN_CHOICES;
}

interface TexToken {
	/** A command (`\qquad`, `\{`, `\\`) or a single character. */
	token: string;
	/** Index of the first character after the token. */
	end: number;
	/** Groups, environments and `\left..\right` pairs open where the token starts; 0 is the top level. */
	depth: number;
}

/** The tokens of a formula in order. A closing token without an opening one is ignored. */
function* texTokens(tex: string): Generator<TexToken> {
	let depth = 0;
	for (const match of tex.matchAll(/\\(?:[a-zA-Z]+|[\s\S]?)|[^\\]/g)) {
		const [token] = match;
		yield { token, end: match.index + token.length, depth };
		if (token === '{' || token === '\\begin' || token === '\\left') depth++;
		else if (token === '}' || token === '\\end' || token === '\\right')
			depth = Math.max(0, depth - 1);
	}
}

/**
 * KaTeX never breaks a formula at a space, so "(A) 1 \qquad (B) 2 \qquad ..." is one unbreakable
 * line that runs off a phone screen. A `\quad` or `\qquad` at the top level of a formula separates
 * items, never parts of one expression: mark each as a place where the line may break.
 * Spaces inside braces, environments and `\left..\right` are left alone (KaTeX could not break
 * there anyway).
 */
export function addBreakpoints(tex: string): string {
	let out = '';
	for (const { token, end, depth } of texTokens(tex)) {
		out += token;
		// nothing to break before when the space ends the formula
		if (
			(token === '\\qquad' || token === '\\quad') &&
			depth === 0 &&
			tex.slice(end).trim() !== ''
		) {
			out += '\\allowbreak ';
		}
	}
	return out;
}

/** What KaTeX is given for a formula, after the repairs the wiki's TeX needs. */
function prepareTex(tex: string, display: boolean): string {
	const source = tabularToArray(
		// layout lengths mean nothing to KaTeX: "\setlength{\tabcolsep}{0.5mm}", "\setlength\tabcolsep{1pt}"
		tex.replace(/\\setlength\s*(?:\{[^}]*\}|\\[a-zA-Z]+)\s*\{[^}]*\}/g, '')
	)
		// the wiki lost the backslash of "\$24.50": a bare $ inside a formula is always currency
		.replace(/(?<!\\)\$/g, '\\$')
		.replace(/\\begin\{eqnarray\*?\}/g, '\\begin{array}{rcl}')
		.replace(/\\end\{eqnarray\*?\}/g, '\\end{array}')
		.replace(/\\begin\{array\}\[[tbc]\]/g, '\\begin{array}');
	return display ? source : addBreakpoints(source);
}

const katexOptions = (display: boolean) =>
	({
		displayMode: display,
		strict: 'ignore',
		trust: false,
		output: 'htmlAndMathml',
		macros: { ...KATEX_MACROS }
	}) as const;

/** A piece of a formula that is really a sentence: text, mathematics or a line break. */
type Segment = { kind: 'text'; value: string } | { kind: 'math'; tex: string } | { kind: 'break' };

/** Shortest `\text{...}` that is treated as prose rather than as a label or a unit. */
export const PROSE_LENGTH = 20;
/** What a `\text{}` may hold to be moved out of the formula: words, and a few escaped characters. */
const PROSE = /^(?:[^\\{}$^_~]|\\[ %&#$_])*$/;

/**
 * The wiki writes whole answer options as text inside one formula:
 * `\textbf{(A)}\ \text{The temperature was cooler than } 80^{\circ} \text{F and it was not sunny.}`
 * KaTeX cannot break a line inside `\text{}`, so such a formula is one long unbreakable line.
 * This splits a formula at its top level into prose (set as ordinary HTML text, which wraps),
 * the mathematics between, and the `\\` line breaks. `null` when the formula holds no prose.
 */
export function splitProse(tex: string): Segment[] | null {
	// one long `\text{}` makes the formula a sentence; then its short ones ("and", "up.") are
	// words of that sentence too
	return scanProse(tex, PROSE_LENGTH) && scanProse(tex, 1);
}

/** The same split, for a `\text{}` of at least `minLength` characters. */
export function scanProse(tex: string, minLength: number): Segment[] | null {
	const segments: Segment[] = [];
	let math = '';
	let prose = false;
	const flush = () => {
		// not trimmed: a trailing "\\ " is a control space
		if (math.trim() !== '') segments.push({ kind: 'math', tex: math });
		math = '';
	};
	let proseEnd = 0;
	for (const { token, end, depth } of texTokens(tex)) {
		if (end <= proseEnd) continue; // inside a `\text{}` already taken as prose
		if (depth === 0 && token === '\\\\') {
			flush();
			segments.push({ kind: 'break' });
			continue;
		}
		const group =
			depth === 0 && /^\\text(?:rm|normal)?$/.test(token)
				? /^\s*\{([^{}]*)\}/.exec(tex.slice(end))
				: null;
		if (
			group &&
			group[1].trim().length >= minLength &&
			PROSE.test(group[1]) &&
			// "\text{...}^2" and "x_\text{...}" are mathematics
			!/[\^_]\s*$/.test(math) &&
			!/^\s*[\^_]/.test(tex.slice(end + group[0].length))
		) {
			flush();
			segments.push({ kind: 'text', value: group[1].replace(/\\([ %&#$_])/g, '$1') });
			prose = true;
			proseEnd = end + group[0].length;
			continue;
		}
		math += token;
	}
	flush();
	return prose ? segments : null;
}

/** A formula as markup. */
export interface RenderedTex {
	html: string;
	/** `false` when KaTeX rejected the formula; `html` then shows its source as an error. */
	rendered: boolean;
}

export function renderTex(tex: string, display: boolean): RenderedTex {
	if (!display) {
		const segments = splitProse(tex);
		if (segments) {
			try {
				const html = segments
					.map((segment) => {
						if (segment.kind === 'text') return escapeHtml(segment.value);
						if (segment.kind === 'break') return '<br>';
						return katex.renderToString(prepareTex(segment.tex, false), {
							...katexOptions(false),
							throwOnError: true
						});
					})
					.join('');
				return { html, rendered: true };
			} catch {
				// a piece that is not a formula on its own: render the formula whole instead
			}
		}
	}
	const source = prepareTex(tex, display);
	try {
		// `throwOnError: false` would print an unknown command as red source text and report
		// nothing, so render strictly and report every failure
		const html = katex.renderToString(source, { ...katexOptions(display), throwOnError: true });
		return { html, rendered: true };
	} catch {
		const html = katex.renderToString(source, { ...katexOptions(display), throwOnError: false });
		return { html, rendered: false };
	}
}

/** Text as HTML character data. */
export const escapeHtml = (text: string) =>
	text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
