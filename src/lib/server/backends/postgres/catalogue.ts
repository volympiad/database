/**
 * What the site says about the catalogue as a whole: the facets, the counts, the table of sources,
 * and the profile that searches are planned with. Each is one pass over the read model, so the
 * backend caches them; see `cached`.
 */
import { ANSWER_KINDS } from '../../../catalogue/answer-types.ts';
import {
	type DatabaseStats,
	type Facets,
	type SourceSummary,
	type TopicFacet
} from '../../../vodb-model.ts';
import { languagesToOffer } from '../../../labels.ts';
import { collator } from '../browse-order.ts';
import type { Directory } from '../directory.ts';
import { sumSources } from '../sources.ts';
import type { Sql } from './connection.ts';
import { licencesOf } from './credit.ts';
import { loadDirectory } from './names.ts';
import { loadRegistry } from './registry.ts';
import { listOf, nullable, number, readRow, readRows, text } from './row.ts';
import { usualFirst } from './usual-text.ts';
import { storedAnswerType } from './vocabulary.ts';

export interface CatalogueProfile {
	years: { min: number; max: number } | null;
	/** Every language there is a text in, as stored. */
	languages: string[];
	/** The topics that have a problem: the subjects first, then those below them, each by name. */
	topics: TopicFacet[];
	directory: Directory;
}

const boundsOf = (min: number | null, max: number | null) =>
	min === null || max === null ? null : { min, max };

async function loadTopics(sql: Sql): Promise<TopicFacet[]> {
	const rows = await sql`
		select t.slug, t.title as name, p.slug as parent, used.problem_count
		from (select topic_id, count(*)::integer as problem_count
		      from vodb.problem_cards, unnest(topic_ids) topic_id group by topic_id) used
		join vodb.topics t on t.id = used.topic_id
		left join vodb.topics p on p.id = t.parent_id`;
	const depth = (slug: string) => slug.split('/').length;
	return readRows('topics', rows, {
		slug: text,
		name: text,
		parent: nullable(text),
		problem_count: number
	})
		.map(({ problem_count, ...topic }) => ({ ...topic, problemCount: problem_count }))
		.sort((a, b) => depth(a.slug) - depth(b.slug) || collator.compare(a.name, b.name));
}

export async function loadProfile(sql: Sql): Promise<CatalogueProfile> {
	const topics = await loadTopics(sql);
	const [years, languages, directory] = await Promise.all([
		sql`
			select min(set_in) as min, max(set_in) as max
			from vodb.problem_cards, unnest(years) set_in`,
		sql`select distinct language from vodb.problem_texts order by language`,
		loadDirectory(sql, topics)
	]);
	const { min, max } = readRow('years', years, { min: nullable(number), max: nullable(number) });
	return {
		years: boundsOf(min, max),
		languages: readRows('languages', languages, { language: text }).map(({ language }) => language),
		topics,
		directory
	};
}

/** The filter options that match at least one problem. */
export async function loadFacets(sql: Sql, profile: CatalogueProfile): Promise<Facets> {
	const [competitions, cards] = await Promise.all([
		sql`
			select c.slug_key as slug, c.common_title as short_name, c.title as name,
			       o.common_title as organisation
			from vodb.collections c left join vodb.organizations o on o.id = c.organization_id
			where exists (select from vodb.problem_cards p where p.collection_ids @> array[c.id])`,
		sql`
			select array(select distinct case when requires_proof then 'proof' else answer_type::text end
			             from vodb.problem_cards
			             where requires_proof or answer_type is not null) as answer_types,
			       min(difficulty)::float8 as min, max(difficulty)::float8 as max
			from vodb.problem_cards`
	]);
	const card = readRow('facets of cards', cards, {
		answer_types: listOf(storedAnswerType),
		min: nullable(number),
		max: nullable(number)
	});
	return {
		competitions: readRows('competition facet', competitions, {
			slug: text,
			short_name: text,
			name: text,
			organisation: nullable(text)
		})
			.map(({ short_name, ...row }) => ({ ...row, shortName: short_name }))
			.sort((a, b) => collator.compare(a.shortName, b.shortName)),
		topics: profile.topics,
		answerTypes: ANSWER_KINDS.filter(({ stored }) =>
			stored.some((type) => card.answer_types.includes(type))
		).map(({ kind }) => kind),
		languages: languagesToOffer(profile.languages),
		years: profile.years,
		difficulty: boundsOf(card.min, card.max)
	};
}

export async function loadStats(sql: Sql): Promise<DatabaseStats> {
	const rows = await sql`
		with placed as (
			select a.scope_id, a.collection_id
			from vodb.problem_cards join vodb.appearances a using (problem_id))
		select (select count(*) from vodb.problem_cards)::integer as problems,
		       count(distinct scope_id)::integer as contests,
		       count(distinct collection_id)::integer as competitions
		from placed`;
	const stats = readRow('statistics', rows, {
		problems: number,
		contests: number,
		competitions: number
	});
	return { ...stats, backend: 'postgres' };
}

/** The sources of the texts that problems are shown in, the largest first. */
export async function loadSources(sql: Sql): Promise<SourceSummary[]> {
	const rows = await sql`
		select t.dataset_id, t.copy_rights_id, coalesce(o.title, k.title) as organiser,
		       count(*)::integer as problems
		from vodb.problem_cards c
		join vodb.collections k on k.id = c.collection_id
		left join vodb.organizations o on o.id = k.organization_id
		left join lateral (
			select * from vodb.problem_texts t where t.problem_id = c.problem_id
			order by ${usualFirst(sql)} limit 1) t on true
		group by t.dataset_id, t.copy_rights_id, organiser`;
	// after the rows, so that it holds every record they name
	const registry = await loadRegistry(sql);
	return sumSources(
		readRows('sources', rows, {
			dataset_id: nullable(text),
			copy_rights_id: nullable(text),
			organiser: text,
			problems: number
		}).map(({ dataset_id, copy_rights_id, organiser, problems }) => {
			// a problem without a text is known from its organiser, as on its own page
			const { name, url } = dataset_id
				? registry.source(dataset_id)
				: { name: organiser, url: null };
			const { copy } = registry.chain({ holder: null, intermediary: null, copy: copy_rights_id });
			return {
				name,
				url,
				licences: licencesOf({ holder: null, intermediary: null, copy }),
				problems
			};
		})
	);
}
