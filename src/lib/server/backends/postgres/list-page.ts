/**
 * One keyset page of a list of matches. What a cursor is, and what makes one unusable, is in
 * `../keyset.ts`. The rows around it are read in the order of an index, or for a query from all that it finds.
 */
import type { Page, PageRequest } from '../../../vodb-model.ts';
import { decodeCursor, encodeCursor, pageSize, type Cursor } from '../keyset.ts';
import type { Sql } from './connection.ts';
import { foundList } from './found-list.ts';
import { indexedList } from './indexed-list.ts';
import type { ListRow, MatchList } from './ordered-list.ts';
import { fitsColumns, keyColumns } from './sort-orders.ts';

type Place = Omit<Page<unknown>, 'items' | 'isClosest'>;
export const EMPTY_PLACE: Place = {
	cursor: null,
	nextCursor: null,
	prevCursor: null,
	total: 0,
	start: 0
};

export async function readListPage(
	sql: Sql,
	list: MatchList,
	request: PageRequest
): Promise<Place & { rows: ListRow[] }> {
	const { sort, query, placing, lastYear } = list;
	const isFound = query !== null;
	const columns = keyColumns(sql, { sort, isFound, placing, lastYear });
	const ordered = isFound ? foundList(sql, list, columns) : indexedList(sql, list, columns);
	const limit = pageSize(request);
	const link = (d: Cursor['d'], { key }: ListRow) => encodeCursor({ s: sort, d, k: key });

	const cursor = decodeCursor(request.cursor);
	if (cursor?.s === sort && fitsColumns(cursor.k, columns)) {
		// one more than the page holds: the row after it, or for a page back the one before it
		const { rows, across, total, before } = await ordered.around(cursor, limit + 1);
		const isOn = cursor.d === 'n';
		// a cursor to the first page, or past the end, names no page: a list has one address for each
		const leadsToPage = across !== null && (isOn ? rows.length > 0 : rows.length > limit);
		if (leadsToPage) {
			const page = isOn ? rows.slice(0, limit) : rows.slice(1);
			const hasNext = isOn ? rows.length > limit : true;
			return {
				rows: page,
				// the one address of a page: "after the row before its first row"
				cursor: link('n', isOn ? across : rows[0]),
				nextCursor: hasNext ? link('n', page[page.length - 1]) : null,
				prevCursor: link('p', page[0]),
				total,
				// a page that ends at the cursor begins its own length before it
				start: isOn ? before : before - page.length
			};
		}
	}
	const { rows, total } = await ordered.first(limit + 1);
	return {
		rows: rows.slice(0, limit),
		cursor: null,
		nextCursor: rows.length > limit ? link('n', rows[limit - 1]) : null,
		prevCursor: null,
		total,
		start: 0
	};
}
