/** The beginning of a statement, for a list that is scanned rather than read. Pure. */

import { endingOf, lettersOf } from './formulas.ts';

/** A tag of sanitised HTML, or the text up to the next one. */
const TOKEN = /<(\/?)([a-z][a-z0-9]*)([^>]*)>|[^<]+/g;

/** Emphasis is kept. A formula is copied as it is; every other tag is only a gap between words. */
const KEPT = new Set(['em', 'strong', 'i', 'b', 'sub', 'sup']);
/** What belongs to the text and cannot stand in a line: the excerpt ends before it. */
const BLOCKS = new Set(['table', 'pre']);
/** The same after other words. A text that begins with one, "(a) Prove that ...", is read item by item. */
const LISTS = new Set(['ul', 'ol', 'dl']);
const VOID = new Set(['br', 'hr', 'img', 'path', 'line']);

/** More than two lines of the list hold at any width: the page cuts it at the end of the second. */
const LETTERS = 150;

/**
 * The first lines of a statement as inline HTML: about `limit` letters, formulas whole and those set
 * apart drawn into the line, figures left out. It ends at a word or a formula, with "…" where a
 * sentence goes on. A formula higher than a line is shown only when there is nothing else. Empty when
 * the statement is a figure or a table and says no more.
 */
export function excerptOf(html: string, limit = LETTERS): string {
	const tokens = [...html.matchAll(TOKEN)];
	let out = '';
	let letters = 0;
	let isCut = false;
	let tallFormula = '';
	const open: string[] = [];

	/** The index of the tag that closes the element opened at `start`. */
	const endOf = (start: number): number => {
		let depth = 0;
		for (let index = start; index < tokens.length; index++) {
			const [token, closing, tag] = tokens[index];
			if (tag === undefined || VOID.has(tag) || token.endsWith('/>')) continue;
			depth += closing ? -1 : 1;
			if (depth === 0) return index;
		}
		return tokens.length - 1;
	};

	for (let index = 0; index < tokens.length && !isCut; index++) {
		const [token, closing, tag, attributes] = tokens[index];
		if (tag === undefined) {
			const text = token.replace(/\s+/g, ' ');
			isCut = letters + text.trim().length > limit;
			const words = isCut ? cut(text, limit - letters) : text;
			out += words;
			letters += words.trim().length;
		} else if (tag === 'span' && /\bclass="katex"/.test(attributes)) {
			const end = endOf(index);
			const formula = tokens
				.slice(index, end + 1)
				.map(([part]) => part)
				.join('');
			index = end;
			isCut = letters > 0 && (letters + lettersOf(formula) > limit || isTall(formula));
			if (isCut) continue;
			if (isTall(formula)) {
				tallFormula ||= formula;
				continue;
			}
			out += formula;
			letters += lettersOf(formula);
		} else if (tag === 'figure') {
			index = endOf(index);
		} else if (BLOCKS.has(tag) || (LISTS.has(tag) && !closing && letters > 0)) {
			isCut = letters > 0;
			index = endOf(index);
		} else if (KEPT.has(tag)) {
			out += closing ? `</${tag}>` : `<${tag}>`;
			if (closing) open.pop();
			else open.push(tag);
		} else if (tag !== 'span' || /\bkatex-display\b/.test(attributes)) {
			out += ' ';
		}
	}
	if (letters === 0) return tallFormula;
	const closing = open
		.reverse()
		.map((tag) => `</${tag}>`)
		.join('');
	return `${isCut ? ellipsis(out) : out}${closing}`.replace(/ {2,}/g, ' ').trim();
}

/**
 * Text of at most `room` letters, ended before a word or an entity it would break. What is written on
 * to a formula that just fits belongs to it.
 */
function cut(text: string, room: number): string {
	return text.slice(0, Math.max(room, endingOf(text).length)).replace(/(?<=\s)\S+$|&[^;\s]*$/, '');
}

/** "…" after what is left of a sentence. After a whole one it would look like a mistake: it has none. */
function ellipsis(text: string): string {
	const end = text.trimEnd().replace(/[,;:]$/, '');
	return /[.!?。？！]$/.test(end.replace(/<[^>]+>/g, '')) ? end : `${end}…`;
}

/** A matrix, a case distinction or lines under each other: higher than a line can be. */
const isTall = (formula: string): boolean => formula.includes('<mtable');
