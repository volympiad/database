/** The problem page: one problem at one of its addresses, and its key when a reader asks for it. */
import type {
	Answer,
	Id,
	LanguageCode,
	ProblemDetail,
	Provenance,
	SolutionLink,
	StatementSource
} from '../../../vodb-model.ts';
import { normaliseSlug } from '../browse-order.ts';
import type { Sql } from './connection.ts';
import { creditOf, licencesOf } from './credit.ts';
import { paperEntries } from './papers.ts';
import {
	creditedAt,
	loadProblems,
	policyOf,
	rightsOf,
	summaryOf,
	type LoadedProblem,
	type Placement
} from './problems.ts';
import { flag, listOf, nullable, readRow, readRows, record, text } from './row.ts';
import { storedAnswerType } from './vocabulary.ts';

export async function getProblem(
	sql: Sql,
	slug: string,
	{ language }: { language?: LanguageCode } = {}
): Promise<ProblemDetail | null> {
	const key = normaliseSlug(slug);
	// one key can be a retired name of one problem and the live name of another: the live one wins
	const rows = await sql`
		select problem_id from vodb.problem_slugs where key = ${key} order by is_canonical desc limit 1`;
	const [found] = readRows('problem address', rows, { problem_id: text });
	if (!found) return null;
	const problem = (await loadProblems(sql, [found.problem_id], () => language)).get(
		found.problem_id
	);
	if (!problem) return null;

	const placement =
		problem.placements.find(({ appearance }) => appearance.slug === key) ?? problem.placements[0];
	const { appearance } = placement;
	const [paper, solutionLink] = await Promise.all([
		appearance.contest ? paperEntries(sql, appearance.contest.slug) : [],
		solutionLinkOf(sql, problem.id)
	]);
	const at = paper.findIndex((entry) => entry.problemId === problem.id);
	const neighbour = (index: number) => {
		const entry = paper[index];
		return at !== -1 && entry ? { slug: entry.slug, label: entry.label } : null;
	};
	return {
		...summaryOf(problem, placement),
		appearances: problem.placements.map((place) => place.appearance),
		provenance: provenanceOf(problem, placement),
		originalLanguage: problem.originalLanguage,
		hasAnswer: problem.hasAnswer,
		solutionLink,
		previous: neighbour(at - 1),
		next: neighbour(at + 1)
	};
}

/** What the library calls the one of the contest itself; any other title says more than fits a button. */
const OFFICIAL = 'Official solution';

/** To the official one, or else to the first by address, so that a page always shows the same. */
async function solutionLinkOf(sql: Sql, problemId: Id): Promise<SolutionLink | null> {
	const rows = await sql`
		select url::text as url, title is not distinct from ${OFFICIAL} as is_official from vodb.links
		where problem_id = ${problemId}::uuid and kind = 'solution'
		order by is_official desc, url limit 1`;
	const [link] = readRows('solution link', rows, { url: text, is_official: flag });
	if (!link) return null;
	const host = new URL(link.url).hostname.replace(/^www\./, '');
	return { url: link.url, label: link.is_official ? OFFICIAL : `Solution at ${host}` };
}

/** Row-level security has the last word: a text it hides is not in the result. */
export async function getSource(
	sql: Sql,
	slug: string,
	language: LanguageCode
): Promise<StatementSource | null> {
	const rows = await sql`
		select s.body, coalesce((
			select json_agg(json_build_object('label', o.label, 'body', own.body) order by o.ordinal)
			from vodb.problem_options o
			join vodb.statement_options own on own.statement_id = s.id and own.label = o.label
			where o.problem_id = s.problem_id), '[]') as options
		from vodb.problem_slugs address
		join vodb.problem_texts t on t.problem_id = address.problem_id
		join vodb.statements s on s.id = t.statement_id
		where address.key = ${normaliseSlug(slug)} and lower(t.language) = ${language} and t.is_displayable
		order by address.is_canonical desc limit 1`;
	const [source] = readRows('text to copy', rows, {
		body: text,
		options: listOf(record({ label: text, body: nullable(text) }))
	});
	return source ?? null;
}

function provenanceOf(problem: LoadedProblem, placement: Placement): Provenance {
	const { text: version } = problem;
	const { competition, organisation, sourceUrl } = placement.appearance;
	const rights = rightsOf(problem, placement);
	return {
		sourceName: version?.source.name ?? organisation?.shortName ?? competition.shortName,
		sourceHome: version?.source.url ?? null,
		sourceUrl: version?.url ?? sourceUrl,
		retrievedAt: version?.retrievedOn ?? null,
		rightsHolder: rights.holder?.holder ?? null,
		credit: creditOf(rights, creditedAt(problem, placement)),
		licences: licencesOf(rights),
		displayPolicy: policyOf(problem)
	};
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The key, through the one function that may read it. */
export async function revealAnswer(sql: Sql, problemId: Id): Promise<Answer | null> {
	if (!UUID.test(problemId)) return null;
	const [keyRows, optionRows] = await Promise.all([
		// as text: a key may be an integer that a JavaScript number cannot hold
		sql`
			select type, value #>> '{}' as value, display, note
			from vodb_site.reveal_answer(${problemId}::uuid) with ordinality
			order by ordinality`,
		sql`
			select array(select label from vodb.problem_options
			             where problem_id = ${problemId}::uuid order by ordinal) as labels`
	]);
	const keys = readRows('answer key', keyRows, {
		type: storedAnswerType,
		value: text,
		display: text,
		note: nullable(text)
	});
	if (keys.length === 0) return null;
	const [{ type }] = keys;
	if (type === 'proof') throw new Error(`Problem ${problemId} asks for a proof and has a key.`);
	// `display` is the key as printed ("080"); a choice or an integer is given as its value
	const accepted = keys.map((key) =>
		key.type === 'select:single' || key.type === 'number:integer' ? key.value : key.display
	);
	// a remark on the whole key stands on each of its rows
	const note = [...new Set(keys.flatMap((key) => key.note ?? []))].join('. ') || null;
	if (type !== 'select:single' && type !== 'select:multiple') {
		return { type, accepted, choices: null, note };
	}
	const { labels } = readRow('answer options', optionRows, { labels: listOf(text) });
	return { type, accepted, choices: labels, note };
}
