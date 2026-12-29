/** The names of competitions and papers: read for the directory, and for the site's lists. */
import { nameWords } from '../../../name-words.ts';
import type { TopicFacet } from '../../../vodb-model.ts';
import { codesOf, isTypedName } from '../aliases.ts';
import { tellPapers } from '../browse-order.ts';
import { createDirectory, type Directory, type ListedCompetition } from '../directory.ts';
import { namesInCompetition } from '../paper-names.ts';
import type { CompetitionName } from '../place-names.ts';
import type { Sql } from './connection.ts';
import { paperOf } from './credit.ts';
import { flag, nullable, number, readRows, text } from './row.ts';

/** The aliases that say more than `known` does, each once. */
export function otherNames(aliases: string[], known: string[]): string[] {
	const knownWords = new Set(known.flatMap(nameWords));
	const names = new Map<string, string>();
	for (const alias of aliases.filter(isTypedName)) {
		const words = nameWords(alias);
		if (words.some((word) => !knownWords.has(word))) names.set(words.join(' '), alias);
	}
	return [...names.values()];
}

/** The directory of every competition and paper of which a problem is held, and of these topics. */
export async function loadDirectory(sql: Sql, topics: TopicFacet[]): Promise<Directory> {
	const [collections, aliases, papers, titles] = await Promise.all([
		sql`
			select c.slug_key as slug, c.title, c.common_title, held.problems
			from (select collection, count(*)::integer as problems
			      from vodb.problem_cards, unnest(collection_ids) collection group by collection) held
			join vodb.collections c on c.id = held.collection`,
		sql`
			select c.slug_key as competition, a.alias, a.year_from::integer as year_from,
			       a.year_to::integer as year_to, a.path is not null as is_of_part
			from vodb.collection_aliases a join vodb.collections c on c.id = a.collection_id`,
		sql`
			select s.slug_key as slug, s.common_title as title, e.common_title as edition_title,
			       e.name as edition, s.part,
			       s.year::integer as year, c.slug_key as competition, held.problems,
			       s.problem_count::integer as full_count,
			       exists (select from vodb.appearances a
			               where a.scope_id = s.id and a.label is not null) as has_numbers
			from (select paper, count(*)::integer as problems
			      from vodb.problem_cards, unnest(paper_ids) paper group by paper) held
			join vodb.sources s on s.id = held.paper
			join vodb.sources e on e.id = s.edition_id
			join vodb.collections c on c.id = s.collection_id`,
		sql`select title from vodb.topics`
	]);
	const always = (name: string): CompetitionName => ({ name, yearFrom: null, yearTo: null });
	const competitions = new Map(
		readRows('competition names', collections, {
			slug: text,
			title: text,
			common_title: text,
			problems: number
		}).map(({ slug, title, common_title, problems }): [string, ListedCompetition] => [
			slug,
			{
				slug,
				name: title,
				shortName: common_title,
				names: [slug, title, common_title].map(always),
				partNames: [],
				problemCount: problems
			}
		])
	);
	const spellings = readRows('competition aliases', aliases, {
		competition: text,
		alias: text,
		year_from: nullable(number),
		year_to: nullable(number),
		is_of_part: flag
	});
	for (const row of spellings) {
		const competition = competitions.get(row.competition);
		if (!competition || !isTypedName(row.alias)) continue;
		if (row.is_of_part) competition.partNames.push(row.alias);
		else {
			competition.names.push({ name: row.alias, yearFrom: row.year_from, yearTo: row.year_to });
		}
	}
	const codes = codesOf(
		spellings.flatMap(({ competition: contest, alias, is_of_part }) =>
			is_of_part || !competitions.has(contest) ? [] : [{ contest, alias }]
		),
		[...competitions.values()].flatMap(({ slug: contest, names }) =>
			names.map(({ name }) => ({ contest, name }))
		)
	);
	for (const { contest, name } of codes) competitions.get(contest)!.names.push(always(name));
	const held = readRows('paper names', papers, {
		slug: text,
		title: text,
		edition_title: text,
		edition: text,
		part: nullable(text),
		year: nullable(number),
		competition: text,
		problems: number,
		full_count: nullable(number),
		has_numbers: flag
	}).map(({ slug, title, edition, part, year, competition, problems, has_numbers, ...row }) => ({
		slug,
		title,
		editionTitle: row.edition_title,
		competition,
		year,
		paper: paperOf(edition, part, year),
		names: namesInCompetition(
			[edition, part].filter(Boolean).join(' '),
			year,
			slug.slice(competition.length)
		),
		problemCount: problems,
		fullCount: row.full_count,
		hasNumbers: has_numbers
	}));
	const byCompetition = Map.groupBy(held, ({ competition }) => competition);
	return createDirectory({
		competitions: [...competitions.values()],
		papers: [...byCompetition.values()].flatMap((contests) => tellPapers(contests)),
		topics,
		mathematics: readRows('topic names', titles, { title: text }).map(({ title }) => title)
	});
}
