/**
 * AoPS wiki HTML of one statement to the HTML and text source the fixture stores. Nothing here
 * touches the network.
 *
 * This is the sanitising step the site relies on: statements are inserted with `{@html}`, so
 * the only markup allowed out of here is the tag allowlist below plus what KaTeX itself emits.
 */
import { createHash } from 'node:crypto';
import * as cheerio from 'cheerio';
import type { AnyNode, Element } from 'domhandler';
import type { FixtureAsset } from '../../src/lib/server/backends/fixture-format.ts';
import type { ConversionLog } from './conversion-log.ts';
import { addBreakpoints, escapeHtml, isChoiceLine, renderTex } from './tex.ts';

/**
 * Tags that survive, mapped to what they become. Everything else is unwrapped. A `Map`, because
 * the name looked up comes from the wiki's HTML: on a plain object `constructor` would be found.
 */
const ALLOWED = new Map([
	['p', 'p'],
	['br', 'br'],
	['b', 'strong'],
	['strong', 'strong'],
	['i', 'em'],
	['em', 'em'],
	['u', 'u'],
	['sup', 'sup'],
	['sub', 'sub'],
	['ul', 'ul'],
	['ol', 'ol'],
	['li', 'li'],
	['dl', 'dl'],
	['dt', 'dt'],
	['dd', 'dd'],
	['hr', 'hr'],
	['table', 'table'],
	['thead', 'thead'],
	['tbody', 'tbody'],
	['tr', 'tr'],
	['td', 'td'],
	['th', 'th'],
	['center', 'div']
]);
const VOID = new Set(['br', 'hr']);
const DROPPED = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template']);

interface Piece {
	html: string;
	text: string;
	/** A figure: must not sit inside a `<p>`. */
	block?: boolean;
}

/** One converted statement. */
export interface Conversion {
	/** Sanitised HTML with KaTeX markup and `<figure data-asset="ID"></figure>` placeholders. */
	html: string;
	/** Plain text with the author's TeX between `$...$` / `$$...$$`, for text search. */
	source: string;
	assets: FixtureAsset[];
	/** Formulas in this statement that KaTeX could not render. */
	texErrors: number;
}

/** What converting one statement accumulates, next to the log of the whole run. */
interface Context {
	log: ConversionLog;
	assets: FixtureAsset[];
	texErrors: number;
}

/** Rejected formulas kept for the build log, and how much of each. */
const ERROR_SAMPLES = 80;
const ERROR_SAMPLE_LENGTH = 160;

/** Markup of a formula, counted; a formula KaTeX rejects is counted as an error as well. */
function formula(tex: string, display: boolean, context: Context): string {
	const { html, rendered } = renderTex(tex, display);
	const { log } = context;
	log.formulas++;
	if (!rendered) {
		context.texErrors++;
		log.katexErrors++;
		if (log.katexErrorSamples.length < ERROR_SAMPLES) {
			log.katexErrorSamples.push(tex.slice(0, ERROR_SAMPLE_LENGTH));
		}
	}
	return html;
}

/** Digits of the hash kept as an asset id: 64 bits, far beyond a collision among a few hundred. */
const ASSET_ID_LENGTH = 16;

/** The asset id is a hash of kind and source, so the same diagram is one asset wherever it is used. */
function figurePlaceholder(kind: FixtureAsset['kind'], source: string, context: Context): Piece {
	const { assets, log } = context;
	const id = createHash('sha256')
		.update(`${kind}\n${source}`)
		.digest('hex')
		.slice(0, ASSET_ID_LENGTH);
	log.assetSources.set(id, { kind, source });
	if (!assets.some((asset) => asset.id === id)) assets.push({ id, kind, alt: 'Diagram' });
	return { html: `<figure data-asset="${id}"></figure>`, text: '\n\n[figure]\n\n', block: true };
}

function convertMath(alt: string, centered: boolean, context: Context): Piece {
	const trimmed = alt.trim();
	if (/^\[asy\]/i.test(trimmed)) {
		const code = trimmed
			.replace(/^\[asy\]/i, '')
			.replace(/\[\/asy\]$/i, '')
			// a few wiki pages were escaped twice
			.replace(/&lt;/g, '<')
			.replace(/&gt;/g, '>')
			.replace(/&quot;/g, '"')
			.replace(/&amp;/g, '&');
		return figurePlaceholder('asymptote', code.trim(), context);
	}
	let tex = trimmed;
	let display = centered;
	let match: RegExpMatchArray | null;
	if ((match = trimmed.match(/^\$\$([\s\S]*)\$\$$/))) {
		tex = match[1];
		display = true;
	} else if ((match = trimmed.match(/^\\\[([\s\S]*)\\\]$/))) {
		tex = match[1];
		display = true;
	} else if ((match = trimmed.match(/^\$([\s\S]*)\$$/))) {
		tex = match[1];
	} else if (/^\\begin\{/.test(trimmed)) {
		display = true;
	}
	tex = tex.trim();
	if (display && isChoiceLine(tex) && addBreakpoints(tex) !== tex) {
		// a centred line of answer options: set it as a line of its own that is allowed to wrap
		// (a display formula never breaks)
		return {
			html: `<span class="vo-choices">${formula(tex, false, context)}</span>`,
			text: `\n\n$${tex}$\n\n`
		};
	}
	// AoPS writes "$\displaystyle ...$" and "\[ ... \]" interchangeably for centred formulas
	return {
		html: formula(tex, display, context),
		text: display ? `\n\n$$${tex}$$\n\n` : `$${tex}$`
	};
}

/** Plain text that may still hold raw `\( .. \)`, `\[ .. \]` or an `align*` block. */
function convertText(raw: string, context: Context): Piece {
	const pattern =
		/\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]|(\\begin\{(align\*?|eqnarray\*?)\}[\s\S]+?\\end\{\4\})/g;
	let html = '';
	let source = '';
	let last = 0;
	for (const match of raw.matchAll(pattern)) {
		const before = raw.slice(last, match.index);
		html += escapeHtml(before);
		source += before.replace(/\$/g, '\\$');
		const display = match[1] === undefined;
		const tex = (match[1] ?? match[2] ?? match[3]).trim();
		html += formula(tex, display, context);
		source += display ? `\n\n$$${tex}$$\n\n` : `$${tex}$`;
		last = match.index + match[0].length;
	}
	const rest = raw.slice(last);
	html += escapeHtml(rest);
	source += rest.replace(/\$/g, '\\$');
	return { html, text: source };
}

function convertChildren(nodes: AnyNode[], context: Context): Piece[] {
	return nodes.flatMap((node) => convertNode(node, context));
}

function concat(pieces: Piece[]): Piece {
	return {
		html: pieces.map((piece) => piece.html).join(''),
		text: pieces.map((piece) => piece.text).join('')
	};
}

function convertNode(node: AnyNode, context: Context): Piece[] {
	if (node.type === 'text') return [convertText(node.data, context)];
	if (node.type !== 'tag') return [];
	const element = node as Element;
	const name = element.name.toLowerCase();
	if (DROPPED.has(name)) return [];

	if (name === 'img') {
		const cls = element.attribs.class ?? '';
		const alt = element.attribs.alt ?? '';
		if (/\blatex(center)?\b/.test(cls)) return [convertMath(alt, /latexcenter/.test(cls), context)];
		const src = element.attribs.src ?? '';
		if (!src) return [];
		return [figurePlaceholder('image', src.startsWith('//') ? `https:${src}` : src, context)];
	}

	const children = convertChildren(element.children, context);
	const tag = ALLOWED.get(name);
	if (!tag) return children;
	if (VOID.has(tag)) return [{ html: `<${tag}>`, text: '\n' }];

	if (tag === 'p') {
		// a figure cannot live inside <p>: split the paragraph around it
		const out: Piece[] = [];
		let run: Piece[] = [];
		const flush = () => {
			const inner = concat(run);
			run = [];
			const bare = inner.html.replace(/<br>/g, '').trim();
			if (bare !== '') out.push({ html: `<p>${inner.html.trim()}</p>`, text: `${inner.text}\n\n` });
		};
		for (const child of children) {
			if (child.block) {
				flush();
				out.push(child);
			} else run.push(child);
		}
		flush();
		return out.map((piece) => ({ ...piece, block: true }));
	}

	const inner = concat(children);
	let attributes = '';
	if (name === 'center') attributes = ' class="vo-center"';
	if (tag === 'td' || tag === 'th') {
		for (const key of ['colspan', 'rowspan']) {
			const value = element.attribs[key];
			if (value && /^\d{1,2}$/.test(value)) attributes += ` ${key}="${value}"`;
		}
	}
	const blockish = !['strong', 'em', 'u', 'sup', 'sub'].includes(tag);
	return [
		{
			html: `<${tag}${attributes}>${inner.html}</${tag}>`,
			text: blockish ? `${inner.text}\n` : inner.text,
			block: blockish
		}
	];
}

/**
 * Converts the wiki HTML of one statement; `null` when the row holds no statement. What was met
 * on the way (formulas, KaTeX failures, figure sources) is added to `log`.
 */
export function convertStatement(content: string | null, log: ConversionLog): Conversion | null {
	if (!content || content.includes('Preceded by')) return null; // empty, or the wiki nav box
	const $ = cheerio.load(content, null, false);
	const context: Context = { log, assets: [], texErrors: 0 };
	const pieces = convertChildren($.root().contents().toArray(), context);
	const html = pieces
		.map((piece) => piece.html)
		.join('')
		.replace(/\n{2,}/g, '\n')
		.trim();
	const source = pieces
		.map((piece) => piece.text)
		.join('')
		.replace(/[ \t]+\n/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
	if (source === '') return null;
	return { html, source, assets: context.assets, texErrors: context.texErrors };
}
