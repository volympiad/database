/**
 * A statement as text without markup, for where no formula can be set: the preview of a link in a chat, the
 * lines below a result of a search engine. Formulas are read from their MathML and written as one types them:
 * "x² + 1/2", "(a + b)/c", "√(x + 1)". Pure.
 */
import { splitFormulas } from './formulas.ts';

interface Node {
	tag: string;
	children: (Node | string)[];
}

const TOKEN = /<(\/?)([a-z]+)[^>]*?(\/?)>|[^<]+/g;

const ENTITIES = new Map([
	['&lt;', '<'],
	['&gt;', '>'],
	['&quot;', '"'],
	['&#39;', "'"],
	['&nbsp;', ' '],
	['&amp;', '&']
]);
const decode = (text: string): string =>
	text.replace(/&(?:lt|gt|quot|#39|nbsp|amp);/g, (entity) => ENTITIES.get(entity)!);

function parse(markup: string): Node {
	const root: Node = { tag: 'math', children: [] };
	const open = [root];
	for (const [token, closing, tag, isEmpty] of markup.matchAll(TOKEN)) {
		if (tag === undefined) open.at(-1)!.children.push(token);
		else if (closing) open.pop();
		else {
			const node = { tag, children: [] };
			open.at(-1)!.children.push(node);
			if (!isEmpty) open.push(node);
		}
	}
	return root;
}

const toScript = (plain: string, script: string) =>
	new Map([...plain].map((sign, index) => [sign, [...script][index]]));
const RAISED = toScript('0123456789+-−=()ni', '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁼⁽⁾ⁿⁱ');
const LOWERED = toScript('0123456789+-−=()aeiknmx', '₀₁₂₃₄₅₆₇₈₉₊₋₋₌₍₎ₐₑᵢₖₙₘₓ');

/** What stands above or below the line: in the small signs there are for it, or behind a mark. */
function script(text: string, signs: Map<string, string>, mark: string): string {
	const letters = [...text.replaceAll(' ', '')];
	if (letters.every((letter) => signs.has(letter))) {
		return letters.map((letter) => signs.get(letter)).join('');
	}
	return mark + (letters.length > 1 ? `(${text})` : text);
}

/** In brackets, unless it is one number, name or bracket already. */
const grouped = (text: string): string =>
	/^√?(?:[\p{L}\p{N}.]+|\([^()]*\))$/u.test(text) ? text : `(${text})`;

/** Signs with a space at each side when they stand between two things. */
const SPACED = /^[=≠<>≤≥≡≈∼+−±×÷⋅·∈∉⊂⊆→↦⇒⇔∣∥⊥≅∩∪]$/;

function row(children: Node['children']): string {
	let text = '';
	for (const child of children) {
		const isSign = typeof child !== 'string' && child.tag === 'mo';
		const part = write(child);
		// a sign before the first number is its own
		text +=
			isSign && SPACED.test(part) && text !== '' && !/[(=<>≤≥,]\s*$/.test(text)
				? ` ${part} `
				: part;
		if (isSign && /^[,:]$/.test(part)) text += ' ';
	}
	return text;
}

function write(node: Node | string): string {
	if (typeof node === 'string') return decode(node);
	const [first, second, third] = node.children
		.filter((child) => typeof child !== 'string')
		.map(write);
	switch (node.tag) {
		case 'annotation':
			return '';
		case 'mspace':
			return ' ';
		case 'mfrac':
			return `${grouped(first)}/${grouped(second)}`;
		case 'msqrt':
			return `√${grouped(row(node.children))}`;
		case 'mroot':
			return `${script(second, RAISED, '')}√${grouped(first)}`;
		case 'msup':
			// a degree is raised already
			return (
				first + (/^[∘°′]+$/.test(second) ? second.replace('∘', '°') : script(second, RAISED, '^'))
			);
		case 'msub':
		case 'munder':
			return first + script(second, LOWERED, '_');
		case 'mover':
			// a bar or an arrow: the letters below it say enough
			return first;
		case 'msubsup':
		case 'munderover':
			return first + script(second, LOWERED, '_') + script(third, RAISED, '^');
		case 'mtr':
			return `${node.children.map(write).join(' ')} `;
		default:
			return row(node.children);
	}
}

/** Tags within a word, "<em>n</em>-gon"; every other is a gap. */
const INLINE = /<\/?(?:span|em|strong|i|b|u|a|sub|sup)\b[^>]*>/g;

const formulaText = (formula: string): string =>
	write(parse(/<math[^]*?<\/math>/.exec(formula)?.[0] ?? ''))
		// between a function and its argument
		.replace(/\u2061(?=\()/g, '')
		.replaceAll('\u2061', ' ')
		.replaceAll('\u200b', '');

/** The beginning of a statement, no longer than `limit` letters and ended at a word. */
export function plainText(html: string, limit: number): string {
	const text = splitFormulas(html)
		.map((part, index) =>
			index % 2 === 1
				? formulaText(part)
				: decode(part.replace(INLINE, '').replace(/<[^>]+>/g, ' '))
		)
		.join('')
		.replace(/\s+/g, ' ')
		.trim();
	if (text.length <= limit) return text;
	return `${text.slice(0, limit).replace(/[\s,;:]*\S*$/, '')}…`;
}
