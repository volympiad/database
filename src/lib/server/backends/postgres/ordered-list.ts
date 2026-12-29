/**
 * What every way to read a list of matches has in common: the matches, the rows around a cursor, and
 * the conditions and the order of its keys as SQL. The ways are `indexed-list.ts` and `found-list.ts`.
 */
import type { Id, LanguageCode, SortKey } from '../../../vodb-model.ts';
import type { Cursor } from '../keyset.ts';
import type { LibraryQuery } from '../library-query.ts';
import type { PlacesAsked } from './contest-places.ts';
import type { Fragment, Sql } from './connection.ts';
import type { KeyColumn, Placing } from './sort-orders.ts';
import { flag, listOf, nullable, number, text } from './row.ts';

export interface MatchList {
	/** What finds the problems; `null` for a list by filters alone. */
	query: LibraryQuery | null;
	places: PlacesAsked;
	/** What `places` asks for; with `none`, the list has no use for them. */
	placing: Placing;
	/** On the card of a match, `c`; all of them hold. */
	conditions: Fragment[];
	sort: SortKey;
	/** See `newestYear`. */
	lastYear: number | null;
}

export interface ListRow {
	id: Id;
	key: number[];
	/** The place it is listed at, `problem_places.choice`; `null` for its first. */
	place: number | null;
	/** Of the text that the query is in; `null` when it was found by its name. */
	language: LanguageCode | null;
	/** Whether no problem has all that was asked for, and this one the most of it. */
	is_closest: boolean;
}

/** `ListRow`, as it is read. */
export const LIST_ROW = {
	id: text,
	key: listOf(number),
	place: nullable(number),
	language: nullable(text),
	is_closest: flag
};

/** What a cursor points at: the rows on its side of the key, and the one across it. */
export interface Surroundings {
	/** The nearest rows on the side the cursor leads to, in the order of the list. */
	rows: ListRow[];
	/** The nearest row on the other side, that of the key included. */
	across: ListRow | null;
	total: number;
	/** The rows before the edge: up to the key for a cursor onwards, before it for one back. */
	before: number;
}

export interface OrderedList {
	/** The first rows, `count` at most. */
	first(count: number): Promise<Pick<Surroundings, 'rows' | 'total'>>;
	/** `count` rows at most to the side of the cursor. */
	around(cursor: Cursor, count: number): Promise<Surroundings>;
}

export type Side = '>' | '>=' | '<' | '<=';
export type Bound = [side: Side, key: number[]];

/** The condition of the matches on one side of a key, in the order of the keys. */
export function beyond(sql: Sql, columns: KeyColumn[], [side, key]: Bound): Fragment {
	const SIDE = { '>': sql`>`, '>=': sql`>=`, '<': sql`<`, '<=': sql`<=` };
	const TYPE = { integer: sql`integer`, numeric: sql`numeric`, float8: sql`float8` };
	const expressions = columns.map(({ expression }) => expression);
	const typed = key.map((part, index) => sql`${part}::${TYPE[columns[index].type]}`);
	return sql`(${sql`,`.join(expressions)}) ${SIDE[side]} (${sql`,`.join(typed)})`;
}

/** The key of a match. */
export const keyOf = (sql: Sql, columns: KeyColumn[]): Fragment =>
	sql`array[${sql`,`.join(columns.map(({ expression }) => sql`(${expression})::float8`))}]`;

/** The order of the keys, or the same backwards. */
export const inOrder = (sql: Sql, columns: KeyColumn[], forwards: boolean): Fragment =>
	sql`,`.join(columns.map(({ expression }) => (forwards ? expression : sql`${expression} desc`)));
