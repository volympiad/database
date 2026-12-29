/** Problem search: filters to conditions, and the problems of one page of what matches. */
import {
	SITE_LANGUAGE,
	type Id,
	type Page,
	type PageRequest,
	type ProblemFilters,
	type ProblemSummary
} from '../../../vodb-model.ts';
import { asksFor } from '../../../catalogue/answer-types.ts';
import { defaultSort } from '../../../search-params.ts';
import { WELL_KNOWN_COMPETITIONS } from '../../../well-known.ts';
import { newestYear } from '../browse-order.ts';
import { libraryQuery } from '../library-query.ts';
import type { CatalogueProfile } from './catalogue.ts';
import type { Connections, Fragment, Sql } from './connection.ts';
import { EMPTY_PLACE, readListPage } from './list-page.ts';
import type { MatchList } from './ordered-list.ts';
import { loadProblems, summaryOf } from './problems.ts';
import { listOf, readRow, text } from './row.ts';

/** The filters with names replaced by ids. `null` when no row can match. */
interface Resolved {
	collectionIds: Id[] | null;
	topicIds: Id[] | null;
	/** Language tag as stored. */
	language: string | null;
}

async function resolve(
	sql: Sql,
	{ competitions, topics, everyTopic, language }: ProblemFilters,
	profile: CatalogueProfile
): Promise<Resolved | null> {
	const stored = language
		? profile.languages.find((entry) => entry.toLowerCase() === language)
		: null;
	if (stored === undefined) return null;
	if (!competitions?.length && !topics?.length) {
		return { collectionIds: null, topicIds: null, language: stored };
	}
	const rows = await sql`
		select array(select id from vodb.collections
		             where slug_key = any(${competitions ?? []}::text[])) as collections,
		       array(select id from vodb.topics where slug = any(${topics ?? []}::text[])) as topics`;
	const found = readRow('filter names', rows, { collections: listOf(text), topics: listOf(text) });
	const collectionIds = competitions?.length ? found.collections : null;
	const topicIds = topics?.length ? found.topics : null;
	if (collectionIds?.length === 0 || topicIds?.length === 0) return null;
	// no problem is about a topic there is not
	if (everyTopic && topicIds && topicIds.length < topics!.length) return null;
	return { collectionIds, topicIds, language: stored };
}

/** What the card `c` of a match says. Contest and year are of its places. */
function conditionsOf(
	sql: Sql,
	{ everyTopic, answerTypes, difficultyMin, difficultyMax }: ProblemFilters,
	{ topicIds, language }: Resolved
): Fragment[] {
	const conditions: Fragment[] = [];
	if (topicIds) {
		conditions.push(sql`c.topic_ids ${everyTopic ? sql`@>` : sql`&&`} ${topicIds}::uuid[]`);
	}
	if (answerTypes?.length) {
		const { proof, types } = asksFor(answerTypes);
		const others = sql`(c.answer_type = any(${types}::vodb.answer_type[]) and c.requires_proof is not true)`;
		conditions.push(proof ? sql`(c.requires_proof or ${others})` : others);
	}
	if (difficultyMin !== undefined) {
		conditions.push(sql`c.difficulty >= ${difficultyMin}::numeric`);
	}
	if (difficultyMax !== undefined) {
		conditions.push(sql`c.difficulty <= ${difficultyMax}::numeric`);
	}
	if (language) {
		// nearly all are in English, which the card says
		conditions.push(
			language === SITE_LANGUAGE
				? sql`c.words is not null`
				: sql`c.problem_id in (select t.problem_id from vodb.problem_texts t where t.language = ${language})`
		);
	}
	return conditions;
}

/** Years beyond these are of no paper, and no integer to the database. */
const YEARS = { from: 0, to: 9999 };

function listFor(
	sql: Sql,
	filters: ProblemFilters,
	resolved: Resolved,
	profile: CatalogueProfile
): MatchList {
	const { q, competitions, yearFrom, yearTo } = filters;
	const sort = filters.sort ?? defaultSort(filters);
	const isOfYears = yearFrom !== undefined || yearTo !== undefined;
	const years = isOfYears
		? { from: Math.max(yearFrom ?? 0, YEARS.from), to: Math.min(yearTo ?? Infinity, YEARS.to) }
		: null;
	const query =
		q === undefined
			? null
			: libraryQuery(q, profile.directory.findPlaces(q, competitions), {
					readable: [SITE_LANGUAGE],
					language: resolved.language,
					known: WELL_KNOWN_COMPETITIONS,
					yearFrom: years?.from ?? null,
					yearTo: years?.to ?? null
				});
	const isPlaced = resolved.collectionIds !== null || years !== null;
	return {
		query,
		places: {
			collectionIds: resolved.collectionIds,
			years,
			knownFirst: sort === 'known',
			isFound: query !== null
		},
		placing: isPlaced ? 'all' : sort === 'known' ? 'known' : 'none',
		conditions: conditionsOf(sql, filters, resolved),
		sort,
		lastYear: newestYear(filters)
	};
}

export async function searchProblems(
	{ sql, wordSearch }: Pick<Connections, 'sql' | 'wordSearch'>,
	profile: CatalogueProfile,
	filters: ProblemFilters,
	request: PageRequest = {}
): Promise<Page<ProblemSummary>> {
	const search = filters.q === undefined ? sql : wordSearch;
	const resolved = await resolve(search, filters, profile);
	if (!resolved) return { items: [], isClosest: false, ...EMPTY_PLACE };
	const list = listFor(search, filters, resolved, profile);
	const { rows, ...place } = await readListPage(search, list, request);
	const languages = new Map(rows.map(({ id, language }) => [id, language]));
	const problems = await loadProblems(
		sql,
		rows.map(({ id }) => id),
		(id) => languages.get(id) ?? filters.language
	);
	return {
		// a problem withdrawn since the last refresh of the read model still matches, and is left out
		items: rows.flatMap(({ id, place }) => {
			const problem = problems.get(id);
			if (!problem) return [];
			// `choice` of the places counts as these are ordered
			const placement = problem.placements[(place ?? 1) - 1] ?? problem.placements[0];
			return [summaryOf(problem, placement)];
		}),
		isClosest: rows.some(({ is_closest }) => is_closest),
		...place
	};
}
