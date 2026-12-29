/**
 * Keyset pagination: the cursor codec, and the cut of one page of a list held in memory.
 *
 * A cursor carries the sort key of the row at the edge of a page, never an offset. A page is
 * addressed as "after the row before its first row", so it has one canonical cursor however it
 * was reached. Cursors arrive from URLs and are untrusted: anything unusable gives the first page.
 */
import {
	DEFAULT_PAGE_SIZE,
	MAX_PAGE_SIZE,
	SORT_KEYS,
	type Page,
	type PageRequest,
	type SortKey
} from '../../vodb-model.ts';

export interface Cursor {
	/** Sort order the cursor belongs to. */
	s: SortKey;
	/** Direction: the page after (`n`) or before (`p`) the key. */
	d: 'n' | 'p';
	/** Sort key of the row at the edge of the page the cursor was made on. */
	k: number[];
}

export function encodeCursor(cursor: Cursor): string {
	return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

/** The cursor a string encodes; `null` for anything that is not one. */
export function decodeCursor(text: string | null | undefined): Cursor | null {
	if (!text) return null;
	try {
		const value: unknown = JSON.parse(Buffer.from(text, 'base64url').toString('utf8'));
		if (typeof value !== 'object' || value === null) return null;
		const { s, d, k } = value as Record<string, unknown>;
		const sort = SORT_KEYS.find((key) => key === s);
		if (sort === undefined || (d !== 'n' && d !== 'p') || !Array.isArray(k)) return null;
		const parts: unknown[] = k;
		const finite = (part: unknown): part is number =>
			typeof part === 'number' && Number.isFinite(part);
		return parts.every(finite) ? { s: sort, d, k: parts } : null;
	} catch {
		return null;
	}
}

/** The number of rows a request is given: what it asks for, within 1..MAX_PAGE_SIZE. */
export const pageSize = ({ limit = DEFAULT_PAGE_SIZE }: PageRequest): number =>
	Math.min(Math.max(Math.trunc(limit) || 1, 1), MAX_PAGE_SIZE);

/** Lexicographic order of sort keys. */
export function compareKeys(a: number[], b: number[]): number {
	for (let i = 0; i < Math.min(a.length, b.length); i++) {
		if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
	}
	return a.length - b.length;
}

/**
 * The page of `matches` that `request` asks for, in the order of their keys. `sort` names the
 * order the keys were made for: a cursor of another order says nothing about this list and is
 * ignored. Keys must be distinct, so that a key names one place in the list.
 */
export function paginate<T extends { key: number[] }>(
	matches: readonly T[],
	sort: SortKey,
	request: PageRequest = {}
): Omit<Page<T>, 'isClosest'> {
	const ordered = [...matches].sort((a, b) => compareKeys(a.key, b.key));
	const limit = pageSize(request);
	const decoded = decodeCursor(request.cursor);
	const cursor = decoded?.s === sort ? decoded : null;
	let start = 0;
	if (cursor?.d === 'n') {
		start = ordered.findIndex((match) => compareKeys(match.key, cursor.k) > 0);
		// a cursor past the end (stale, or made up) has no page: start over, never answer
		// "N problems" above an empty list
		if (start === -1) start = 0;
	} else if (cursor?.d === 'p') {
		// the row the cursor was made at; past the end there is none, as above
		const end = ordered.findIndex((match) => compareKeys(match.key, cursor.k) >= 0);
		start = Math.max(0, end - limit);
	}
	const items = ordered.slice(start, start + limit);
	const first = items.at(0);
	const last = items.at(-1);
	return {
		items,
		// the one address of this page: "after the row before its first row"
		cursor: start > 0 ? encodeCursor({ s: sort, d: 'n', k: ordered[start - 1].key }) : null,
		nextCursor:
			last && start + items.length < ordered.length
				? encodeCursor({ s: sort, d: 'n', k: last.key })
				: null,
		prevCursor: first && start > 0 ? encodeCursor({ s: sort, d: 'p', k: first.key }) : null,
		total: ordered.length,
		start
	};
}
