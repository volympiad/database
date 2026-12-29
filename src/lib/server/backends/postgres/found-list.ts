/**
 * A list of what a query finds. A common word is in tens of thousands of problems, and to know the best of them
 * all have to be found, so everything a page needs comes from one statement that finds them once.
 */
import { compareKeys } from '../keyset.ts';
import { placesIn } from './contest-places.ts';
import type { Fragment, Sql } from './connection.ts';
import {
	beyond,
	inOrder,
	keyOf,
	LIST_ROW,
	type Bound,
	type MatchList,
	type OrderedList
} from './ordered-list.ts';
import { number, oneOf, readRows } from './row.ts';
import type { KeyColumn } from './sort-orders.ts';

const CARDS = 'join vodb.problem_cards c on c.problem_id = found.problem_id';

/** `columns` begin with the relevance, negated, when that is the order. */
export function foundList(
	sql: Sql,
	{ query, places, placing, conditions, sort }: MatchList,
	columns: KeyColumn[]
): OrderedList {
	const isRanked = sort === 'relevance';
	const isPlaced = placing !== 'none';
	const cards = sql.unsafe(CARDS);
	const placed = isPlaced
		? sql`${placing === 'all' ? sql`join` : sql`left join`} ${placesIn(sql, places)} placed
		      on placed.problem_id = found.problem_id`
		: sql``;
	/** All that is found and fits the filters. Every problem that is found has a card. */
	const allHits = sql`
		with found as materialized (select * from vodb.found_problems(${JSON.stringify(query)}::text::jsonb)),
		hits as materialized (
			select found.*${isPlaced ? sql`, placed.choice, placed.year, placed.year_rank, placed.is_numbered, placed.is_known` : sql``}
			from found ${placed} ${conditions.length > 0 ? sql`${cards} where ${sql` and `.join(conditions)}` : sql``})`;
	const place = isPlaced
		? sql`cross join lateral (
				select case when found.choice is not null then found.problem_id end as problem_id, found.choice,
				       found.year, found.year_rank, found.is_numbered, found.is_known) place`
		: sql``;
	const total = sql`(select count(*) from hits)::integer as total`;

	/**
	 * Up to `count` matches beyond a key, or from the start. Reading the card of every hit takes longer
	 * than finding them, so in the order of relevance only those are read that can be among them: enough of
	 * the next most relevant, and what ties with the last of these.
	 */
	function nearest(bound: Bound | null, forwards: boolean, count: number): Fragment {
		const [beyondIt, order, upTo, end] = forwards
			? [sql`>=`, sql``, sql`<=`, sql`'infinity'`]
			: [sql`<=`, sql`desc`, sql`>=`, sql`'-infinity'`];
		const ofKey = bound && sql`${bound[1][0]}::float8`;
		// those as relevant as the key may all be on its other side: enough of the next are read beside them
		const strictly = forwards ? sql`>` : sql`<`;
		const canBeAmong = sql`
			and ${ofKey ? sql`-found.relevance ${beyondIt} ${ofKey}` : sql`true`}
			and -found.relevance ${upTo} coalesce(
				(select -relevance from hits
				 where ${ofKey ? sql`-relevance ${strictly} ${ofKey}` : sql`true`}
				 order by -relevance ${order} offset ${count - 1} limit 1), ${end}::float8)`;
		return sql`
			select found.problem_id as id, ${keyOf(sql, columns)} as key,
			       ${isPlaced ? sql`coalesce(place.choice, found.place)` : sql`found.place`} as place,
			       lower(found.language) as language, found.is_closest
			from hits found ${cards} ${place}
			where ${bound ? beyond(sql, columns, bound) : sql`true`} ${isRanked ? canBeAmong : sql``}
			order by ${inOrder(sql, columns, forwards)}
			limit ${count}`;
	}

	/** How many matches are on one side of a key. */
	const countOf = (bound: Bound): Fragment =>
		isRanked
			? sql`(select count(*) from hits where -relevance < ${bound[1][0]}::float8)
			      + (select count(*) from hits found ${cards} ${place}
			         where -found.relevance = ${bound[1][0]}::float8 and ${beyond(sql, columns, bound)})`
			: sql`(select count(*) from hits found ${cards} ${place} where ${beyond(sql, columns, bound)})`;

	return {
		async first(count) {
			const rows = readRows(
				'search page',
				await sql`${allHits} select page.*, ${total} from (${nearest(null, true, count)}) page`,
				{ ...LIST_ROW, total: number }
			);
			rows.sort((a, b) => compareKeys(a.key, b.key));
			return { rows, total: rows.at(0)?.total ?? 0 };
		},
		async around({ d, k: key }, count) {
			const isOn = d === 'n';
			const found = await sql`
				${allHits},
				counted as (select ${total}, (${countOf([isOn ? '<=' : '<', key])})::integer as before)
				select around.*, total, before from counted, (
					select 'rows' as part, page.* from (${nearest([isOn ? '>' : '<', key], isOn, count)}) page
					union all
					select 'across', edge.* from (${nearest([isOn ? '<=' : '>=', key], !isOn, 1)}) edge
				) around`;
			const read = readRows('search page', found, {
				...LIST_ROW,
				part: oneOf('rows', 'across'),
				total: number,
				before: number
			});
			return {
				rows: read.filter(({ part }) => part === 'rows').sort((a, b) => compareKeys(a.key, b.key)),
				across: read.find(({ part }) => part === 'across') ?? null,
				total: read.at(0)?.total ?? 0,
				before: read.at(0)?.before ?? 0
			};
		}
	};
}
