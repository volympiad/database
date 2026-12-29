/** The place a list has a problem at, which gives it its name and its number there. */
import type { Id } from '../../../vodb-model.ts';
import { WELL_KNOWN_COMPETITIONS } from '../../../well-known.ts';
import type { Fragment, Sql } from './connection.ts';

export interface PlacesAsked {
	/** `null` for any contest. */
	collectionIds: Id[] | null;
	/** Inclusive; `null` for any year, and for a place of none. */
	years: { from: number; to: number } | null;
	/** Whether the places in well-known contests go before the others. */
	knownFirst: boolean;
	/** Whether a query found the problems, as `found`: a place that it named goes before all others. */
	isFound: boolean;
}

/** The conditions hold for one and the same place `p`: of the AMC 10, and of 2020 there. */
const isAsked = (sql: Sql, { collectionIds, years }: PlacesAsked): Fragment => sql`
	${collectionIds ? sql`p.collection_id = any(${collectionIds}::uuid[])` : sql`true`}
	and ${years ? sql`p.year between ${years.from}::integer and ${years.to}::integer` : sql`true`}`;

/**
 * Of each problem the best place that is asked for, as `(select problem_id, choice, year, year_rank,
 * is_numbered, is_known ...)`. Without contests and years only the well-known places are looked at: every
 * other problem stands at its first, which is on its card.
 */
export function placesIn(sql: Sql, asked: PlacesAsked): Fragment {
	const known = sql`p.collection_id = any(array(
		select id from vodb.collections where slug_key = any(${WELL_KNOWN_COMPETITIONS}::text[])))`;
	const isKnown = sql`(p.label_key is not null and ${known})`;
	const isEverywhere = asked.collectionIds === null && asked.years === null;
	return sql`
		(select distinct on (p.problem_id) p.problem_id, p.choice, p.year, p.year_rank,
		        p.label_key is not null as is_numbered, ${isKnown} as is_known
		 from vodb.problem_places p
		 ${asked.isFound ? sql`join found named on named.problem_id = p.problem_id` : sql``}
		 where ${isEverywhere ? isKnown : isAsked(sql, asked)}
		 order by p.problem_id,
		          ${asked.isFound ? sql`p.choice is not distinct from named.place desc,` : sql``}
		          ${asked.knownFirst ? sql`${isKnown} desc,` : sql``} p.choice)`;
}
