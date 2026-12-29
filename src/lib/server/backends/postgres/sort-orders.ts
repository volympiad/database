/**
 * The sort orders as lists of ascending key columns, so that "after this row" is one row comparison
 * and the order of a plain list reads straight from an index. The columns are those of
 * `vodb.problem_cards` (alias `c`), or where the list has the problems at places those of `place`, see
 * `contest-places.ts`. The expressions on `c` are those of the indexes in `../data/schema/v2.sql`, word
 * for word: an expression that differs still sorts correctly, and scans the table to do it. So does a
 * key compared as another type than its column's, which is why each column names its own. Only `known`
 * has no index: the list of contests is the site's, not the schema's.
 */
import type { SortKey } from '../../../vodb-model.ts';
import type { Fragment, Sql } from './connection.ts';

export interface KeyColumn {
	expression: Fragment;
	type: 'integer' | 'numeric' | 'float8';
}

const integer = (expression: Fragment): KeyColumn => ({ expression, type: 'integer' });
const numeric = (expression: Fragment): KeyColumn => ({ expression, type: 'numeric' });
const float8 = (expression: Fragment): KeyColumn => ({ expression, type: 'float8' });

/** 0 for the problems of a well-known contest with a number there, 1 for the others. */
const isObscure = (sql: Sql) => sql`(place.is_known is not true)::integer`;

/** 1 for a problem that has nothing to read in the language of the site. */
const isUnread = (sql: Sql) => sql`(c.words is null)::integer`;

/** Which problems have a `place`: none, all, or those that are asked for by nothing but their fame. */
export type Placing = 'none' | 'all' | 'known';

export interface ListOrder {
	sort: SortKey;
	/** Whether a query found the problems, with a relevance. */
	isFound: boolean;
	placing: Placing;
	/**
	 * See `newestYear`; the order `newest` heeds it by where it begins, `beginningOf`, to keep its
	 * index.
	 */
	lastYear: number | null;
}

export function keyColumns(sql: Sql, { sort, isFound, placing, lastYear }: ListOrder): KeyColumn[] {
	/** What the place says, and where there is none the card. */
	const either = (ofPlace: Fragment, ofCard: Fragment) => {
		if (placing === 'none') return ofCard;
		if (placing === 'all') return ofPlace;
		return sql`(case when place.problem_id is null then ${ofCard} else ${ofPlace} end)`;
	};
	const year = either(sql`place.year`, sql`c.year`);
	// undated editions last: no year is above -0 or below 9999
	const rank = integer(either(sql`place.year_rank`, sql`c.year_rank`));
	const latest = integer(sql`coalesce(-${year}, 0)`);
	const earliest = integer(sql`coalesce(${year}, 9999)`);
	switch (sort) {
		case 'known':
			return [
				// one number: by a column of the card alone Postgres begins to sort before it has the
				// places, and then looks for the place of each problem in all of them, for half a minute
				integer(sql`(2 * ${isUnread(sql)} + ${isObscure(sql)})`),
				integer(sql`coalesce(${year} > ${lastYear}::integer, false)::integer`),
				latest,
				// without a number its address is its code
				integer(sql`(not ${either(sql`place.is_numbered`, sql`(c.slug <> c.code)`)})::integer`),
				rank
			];
		case 'newest':
			return [latest, rank];
		case 'oldest':
			return [earliest, rank];
		// unrated problems last, either way: difficulty ends at 10
		case 'easiest':
			return [numeric(sql`coalesce(c.difficulty, 99)`), latest, rank];
		case 'hardest':
			return [numeric(sql`coalesce(-c.difficulty, 99)`), latest, rank];
		case 'relevance':
			return isFound ? [float8(sql`-found.relevance`), latest, rank] : [latest, rank];
	}
}

const INTEGER_MAX = 2 ** 31 - 1;

/**
 * The key after which a list begins that does not begin with the first: it goes on from there to the
 * last key, and ends with the keys up to this one. `null` for a list in the order of its keys.
 */
export const beginningOf = (sort: SortKey, lastYear: number | null): number[] | null =>
	sort === 'newest' && lastYear !== null ? [-(lastYear + 1), INTEGER_MAX] : null;

/** Whether the key of a cursor, which comes from a URL, can be compared with these columns. */
export const fitsColumns = (key: number[], columns: KeyColumn[]): boolean =>
	key.length === columns.length &&
	key.every(
		(part, index) =>
			columns[index].type !== 'integer' || (Number.isInteger(part) && Math.abs(part) <= INTEGER_MAX)
	);
