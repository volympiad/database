/** A list by filters alone: every side of a cursor is read in the order of an index from there on, and no further. */
import { compareKeys } from '../keyset.ts';
import type { Fragment, Sql } from './connection.ts';
import {
	beyond,
	inOrder,
	keyOf,
	LIST_ROW,
	type Bound,
	type ListRow,
	type MatchList,
	type OrderedList,
	type Side
} from './ordered-list.ts';
import { placesIn } from './contest-places.ts';
import { number, readRow, readRows } from './row.ts';
import { beginningOf, type KeyColumn } from './sort-orders.ts';

export function indexedList(
	sql: Sql,
	{ places, placing, conditions, sort, lastYear }: MatchList,
	columns: KeyColumn[]
): OrderedList {
	const fits = sql`where ${conditions.length > 0 ? sql` and `.join(conditions) : sql`true`}`;
	const place = placing === 'none' ? null : placesIn(sql, places);
	const placed = place
		? sql`${placing === 'all' ? sql`join` : sql`left join`} ${place} place on place.problem_id = c.problem_id`
		: sql``;
	const matches = sql`from vodb.problem_cards c ${placed} ${fits}`;
	const hits = placing === 'all' ? matches : sql`from vodb.problem_cards c ${fits}`;
	const beginning = beginningOf(sort, lastYear);
	/** Whether a key is of the part that ends a list which does not begin with its first key. */
	const isInEnd = (key: number[]) => beginning !== null && compareKeys(key, beginning) <= 0;

	/** Up to `count` matches within the bounds, in the order of the keys or backwards. */
	async function between(bounds: Bound[], forwards: boolean, count: number): Promise<ListRow[]> {
		const rows = await sql`
			select c.problem_id as id, ${keyOf(sql, columns)} as key, ${place ? sql`place.choice` : sql`null::integer`} as place,
			       null as language, false as is_closest
			${matches} ${sql` `.join(bounds.map((bound) => sql`and ${beyond(sql, columns, bound)}`))}
			order by ${inOrder(sql, columns, forwards)}
			limit ${count}`;
		return readRows('search page', rows, LIST_ROW);
	}

	/** Up to `count` matches on one side of a key, the nearest first. `null`: from the start. */
	async function edges(side: Side, key: number[] | null, count: number): Promise<ListRow[]> {
		const forwards = side.startsWith('>');
		const bounds: Bound[] = key ? [[side, key]] : [];
		if (!beginning) return between(bounds, forwards, count);
		const parts: [main: Bound, end: Bound] = [
			['>', beginning],
			['<=', beginning]
		];
		const startsInEnd = key !== null && isInEnd(key);
		const [own, other] = startsInEnd ? parts.toReversed() : parts;
		// this way the list runs on into its other part, and the key alone bounds the search in this one
		const runsOn = forwards !== startsInEnd;
		const rows = await between(key && runsOn ? bounds : [...bounds, own], forwards, count);
		if (!runsOn || rows.length === count) return rows;
		return [...rows, ...(await between([other], forwards, count - rows.length))];
	}

	/** The condition of the matches that are listed before a key, or up to it. */
	function listedBefore(side: '<' | '<=', key: number[]): Fragment {
		const isBefore = beyond(sql, columns, [side, key]);
		if (!beginning) return isBefore;
		const isInMain = beyond(sql, columns, ['>', beginning]);
		return isInEnd(key) ? sql`(${isInMain} or ${isBefore})` : sql`(${isInMain} and ${isBefore})`;
	}

	return {
		async first(count) {
			const [rows, counted] = await Promise.all([
				edges('>', null, count),
				sql`select count(*)::integer as total ${hits}`
			]);
			return { rows, total: readRow('search count', counted, { total: number }).total };
		},
		async around({ d, k: key }, count) {
			const isOn = d === 'n';
			const [rows, [across], counted] = await Promise.all([
				edges(isOn ? '>' : '<', key, count),
				edges(isOn ? '<=' : '>=', key, 1),
				sql`
					select count(*)::integer as total,
					       count(*) filter (where ${listedBefore(isOn ? '<=' : '<', key)})::integer as before
					${matches}`
			]);
			return {
				rows: isOn ? rows : rows.reverse(),
				across: across ?? null,
				...readRow('search count', counted, { total: number, before: number })
			};
		}
	};
}
