/** Papers and competitions: what a reader browses. */
import type {
	CompetitionDetail,
	CompetitionGroup,
	CompetitionSummary,
	ContestDetail,
	ContestSummary,
	Id,
	LanguageCode,
	Organisation,
	TimeGiven
} from '../../../vodb-model.ts';
import {
	editionsOf,
	neighbours,
	normaliseSlug,
	sameYear,
	sortGroups,
	tellPapers,
	yearsAround
} from '../browse-order.ts';
import type { Sql } from './connection.ts';
import { paperOf } from './credit.ts';
import { otherNames } from './names.ts';
import { loadProblems, summaryOf } from './problems.ts';
import { flag, listOf, nullable, number, oneOf, readRows, record, text } from './row.ts';

/** A problem's place in a paper, as the paper lists it. */
export interface PaperEntry {
	problemId: Id;
	slug: string;
	label: string | null;
}

/** The problems of the paper with this slug: in printed order, then those without a number. */
export async function paperEntries(sql: Sql, contestSlug: string): Promise<PaperEntry[]> {
	const rows = await sql`
		select a.problem_id, coalesce(a.slug_key, c.slug_key) as slug_key, a.label::text as label
		from vodb.sources s
		join vodb.appearances a on a.scope_id = s.id
		join vodb.problem_cards c on c.problem_id = a.problem_id
		where s.slug_key = ${contestSlug}
		order by a.label is null, a.label collate vodb.natural_order,
		         a.printed_label collate vodb.natural_order,
		         coalesce(a.slug_key, c.slug_key) collate vodb.natural_order`;
	return readRows('paper', rows, {
		problem_id: text,
		slug_key: text,
		label: nullable(text)
	}).map((row) => ({
		problemId: row.problem_id,
		slug: row.slug_key,
		label: row.label
	}));
}

/** The papers of a competition of which a problem is held. */
async function contestsOf(sql: Sql, competitionId: Id): Promise<ContestSummary[]> {
	const rows = await sql`
		select s.id, s.slug_key, s.common_title as name, e.name as edition, s.part,
		       s.year::integer as year,
		       case when s.held_precision = 'day' then s.held_on::text end as date,
		       held.problems, s.problem_count::integer as full_count,
		       exists (select from vodb.appearances a
		               where a.scope_id = s.id and a.label is not null) as has_numbers
		from (select paper, count(*)::integer as problems
		      from vodb.problem_cards, unnest(paper_ids) paper
		      where collection_ids @> array[${competitionId}::uuid] group by paper) held
		join vodb.sources s on s.id = held.paper
		join vodb.sources e on e.id = s.edition_id
		where s.collection_id = ${competitionId}`;
	const held = readRows('papers of a competition', rows, {
		id: text,
		slug_key: text,
		name: text,
		edition: text,
		part: nullable(text),
		year: nullable(number),
		date: nullable(text),
		problems: number,
		full_count: nullable(number),
		has_numbers: flag
	});
	return tellPapers(
		held.map((row) => ({
			id: row.id,
			slug: row.slug_key,
			competitionId,
			year: row.year,
			paper: paperOf(row.edition, row.part, row.year),
			name: row.name,
			date: row.date,
			problemCount: row.problems,
			fullCount: row.full_count,
			hasNumbers: row.has_numbers
		}))
	);
}

/** A competition with its totals, its organiser, and the country to list it under. */
interface CompetitionRow {
	summary: CompetitionSummary;
	organisation: Organisation | null;
	country: string | null;
}

/** The competitions of which a problem is held: all of them, or the one with this id. */
async function loadCompetitions(sql: Sql, id: Id | null): Promise<CompetitionRow[]> {
	const ofOne = id === null ? sql`` : sql`where collection_ids @> array[${id}::uuid]`;
	const rows = await sql`
		with cards as materialized (select collection_ids, paper_ids from vodb.problem_cards ${ofOne}),
		held as (select collection_id, count(*)::integer as problems
		         from cards, unnest(collection_ids) collection_id group by collection_id),
		papers as (select s.collection_id, count(*)::integer as contests,
		                  min(s.year)::integer as first_year, max(s.year)::integer as last_year
		           from (select distinct unnest(paper_ids) as id from cards) paper
		           join vodb.sources s using (id) group by s.collection_id)
		select c.id, c.slug_key, c.title, c.common_title, c.organization_id,
		       coalesce(papers.contests, 0) as contests, papers.first_year, papers.last_year, held.problems,
		       o.slug_key as organisation_slug, o.title as organisation_title,
		       o.common_title as organisation_common_title, o.country::text as organisation_country,
		       o.url::text as organisation_url, c.country::text as country,
		       array(select a.alias from vodb.collection_aliases a
		             where a.collection_id = c.id and a.path is null order by a.alias) as aliases
		from held
		join vodb.collections c on c.id = held.collection_id
		left join papers on papers.collection_id = c.id
		left join vodb.organizations o on o.id = c.organization_id
		${id === null ? sql`` : sql`where c.id = ${id}`}`;
	return readRows('competitions', rows, {
		id: text,
		slug_key: text,
		title: text,
		common_title: text,
		organization_id: nullable(text),
		contests: number,
		first_year: nullable(number),
		last_year: nullable(number),
		problems: number,
		organisation_slug: nullable(text),
		organisation_title: nullable(text),
		organisation_common_title: nullable(text),
		organisation_country: nullable(text),
		organisation_url: nullable(text),
		country: nullable(text),
		aliases: listOf(text)
	}).map((row) => ({
		summary: {
			id: row.id,
			slug: row.slug_key,
			organisationId: row.organization_id,
			name: row.title,
			shortName: row.common_title,
			contestCount: row.contests,
			problemCount: row.problems,
			firstYear: row.first_year,
			lastYear: row.last_year,
			aliases: otherNames(row.aliases, [row.title, row.common_title, row.slug_key])
		},
		organisation:
			row.organization_id !== null &&
			row.organisation_slug !== null &&
			row.organisation_title !== null &&
			row.organisation_common_title !== null
				? {
						id: row.organization_id,
						slug: row.organisation_slug,
						name: row.organisation_title,
						shortName: row.organisation_common_title,
						country: row.organisation_country,
						url: row.organisation_url
					}
				: null,
		country: row.organization_id === null ? row.country : row.organisation_country
	}));
}

/** How long a sitting takes, as a row of `vodb.sources` has it. */
const allowed = {
	minutes: nullable(number),
	basis: nullable(oneOf('official', 'usual'))
};

/** Without a basis the import did not say, which counts as official. */
const timeOf = (row: { minutes: number | null; basis: string | null }): TimeGiven | null =>
	row.minutes === null ? null : { minutes: row.minutes, isOfficial: row.basis !== 'usual' };

export async function getContest(
	sql: Sql,
	slug: string,
	{ language }: { language?: LanguageCode } = {}
): Promise<ContestDetail | null> {
	const key = normaliseSlug(slug);
	const rows = await sql`
		select s.slug_key, s.collection_id,
		       s.duration_minutes::integer as minutes, s.duration_basis::text as basis,
		       -- a day that counts its problems anew is a paper of its own
		       (select coalesce(jsonb_agg(jsonb_build_object('name', d.name,
		                 'minutes', d.duration_minutes, 'basis', d.duration_basis)
		                 order by d.ordinal, d.name), '[]')
		        from vodb.sources d
		        where d.parent_id = s.id and d.kind = 'day' and not d.restarts_numbering) as days
		from vodb.sources s
		where s.slug_key = ${key} or s.id = (
			select r.source_id from vodb.slug_redirects r
			where r.slug_key = ${key} and r.source_id is not null)
		order by s.slug_key <> ${key} limit 1`;
	const [found] = readRows('contest', rows, {
		slug_key: text,
		collection_id: text,
		...allowed,
		days: listOf(record({ name: text, ...allowed }))
	});
	if (!found) return null;
	const [entries, contests, [competition]] = await Promise.all([
		paperEntries(sql, found.slug_key),
		contestsOf(sql, found.collection_id),
		loadCompetitions(sql, found.collection_id)
	]);
	const contest = contests.find((paper) => paper.slug === found.slug_key);
	if (!contest || !competition || entries.length === 0) return null;
	const problems = await loadProblems(
		sql,
		entries.map((entry) => entry.problemId),
		() => language
	);
	return {
		...contest,
		problemCount: entries.length,
		competition: {
			id: competition.summary.id,
			slug: competition.summary.slug,
			organisationId: competition.summary.organisationId,
			name: competition.summary.name,
			shortName: competition.summary.shortName
		},
		organisation: competition.organisation,
		entries: entries.map((entry) => {
			const problem = problems.get(entry.problemId);
			const placement = problem?.placements.find(
				({ appearance }) => appearance.contest?.slug === contest.slug
			);
			if (!problem || !placement)
				throw new Error(`Paper ${contest.slug} lists ${entry.slug}, which is gone.`);
			return {
				label: entry.label,
				ordinal: placement.appearance.ordinal,
				problem: summaryOf(problem, placement),
				hasAnswer: problem.hasAnswer
			};
		}),
		...neighbours(contests, contest.slug),
		sameYear: sameYear(contests, contest.slug),
		...yearsAround(contests, contest.slug),
		time: timeOf(found),
		days: found.days.map((day) => ({ name: day.name, time: timeOf(day) }))
	};
}

export async function getCompetition(sql: Sql, slug: string): Promise<CompetitionDetail | null> {
	const key = normaliseSlug(slug);
	const rows = await sql`
		select c.id from vodb.collections c
		where c.slug_key = ${key} or c.id = (
			select r.collection_id from vodb.slug_redirects r
			where r.slug_key = ${key} and r.collection_id is not null)
		order by c.slug_key <> ${key} limit 1`;
	const [found] = readRows('competition', rows, { id: text });
	if (!found) return null;
	const [[competition], contests] = await Promise.all([
		loadCompetitions(sql, found.id),
		contestsOf(sql, found.id)
	]);
	if (!competition) return null;
	return {
		...competition.summary,
		organisation: competition.organisation,
		editions: editionsOf(contests)
	};
}

export async function listCompetitions(sql: Sql): Promise<CompetitionGroup[]> {
	const groups = new Map<string, CompetitionGroup>();
	for (const { summary, organisation, country } of await loadCompetitions(sql, null)) {
		// without an organiser, the country is all there is to group by
		const key = organisation?.id ?? `country ${country}`;
		const group = groups.get(key) ?? { organisation, country, competitions: [] };
		groups.set(key, group);
		group.competitions.push(summary);
	}
	return sortGroups([...groups.values()]);
}
