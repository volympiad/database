/**
 * Problems by id, with everything a card or a page shows. Lists and pages go through `loadProblems`,
 * so a problem looks the same wherever it is listed; a list of twenty costs the same few queries as
 * one problem. No column of these queries holds an answer key.
 */
import { askedType, type StoredAnswerType } from '../../../catalogue/answer-types.ts';
import type {
	Appearance,
	Id,
	LanguageCode,
	ProblemSummary,
	ServedPolicy,
	Topic
} from '../../../vodb-model.ts';
import { closeUp, tieFormulas } from '../../formulas.ts';
import { titleFrom } from '../browse-order.ts';
import { resolveFigures, withOptions, type FigureTarget } from '../../statement.ts';
import type { Sql } from './connection.ts';
import {
	listCreditOf,
	paperOf,
	type Chain,
	type Credited,
	type Place,
	type Terms
} from './credit.ts';
import { figureUrl, imageType } from './figures.ts';
import { loadRegistry, type Source } from './registry.ts';
import { flag, listOf, nullable, number, oneOf, readRows, record, text } from './row.ts';
import { usualText, type TextState } from './usual-text.ts';
import { storedAnswerType } from './vocabulary.ts';

/** A place of the problem, as deep as it is known. */
export interface Placement extends Place {
	appearance: Appearance;
}

/** A text of a problem. */
interface Version extends TextState {
	statementId: Id;
	isOriginal: boolean;
	rights: Chain<Id>;
	datasetId: Id;
	retrievedOn: string | null;
	/** Where this very text can be read. */
	url: string | null;
}

/** The text chosen for the reader. */
export interface ShownText extends Omit<Version, 'rights'> {
	/** Whether it is the one shown when no language is asked for. */
	isUsual: boolean;
	rights: Chain<Terms>;
	/** The place the text comes from. */
	source: Source;
}

export interface LoadedProblem {
	id: Id;
	slug: string;
	/** What it asks for. */
	answerType: StoredAnswerType | null;
	hasAnswer: boolean;
	difficulty: number | null;
	subjects: ProblemSummary['subjects'];
	topics: Topic[];
	/** Primary first. Never empty. */
	placements: Placement[];
	languages: LanguageCode[];
	originalLanguage: LanguageCode | null;
	/** `null` when no text is on file in any language. */
	text: ShownText | null;
	statementHtml: string | null;
}

/**
 * The problems with these ids, each with its text in the language `languageOf` gives where there is
 * one, else its usual text. A problem without a card, or of no competition, is left out.
 */
export async function loadProblems(
	sql: Sql,
	ids: Id[],
	languageOf: (id: Id) => LanguageCode | undefined = () => undefined
): Promise<Map<Id, LoadedProblem>> {
	if (ids.length === 0) return new Map();
	const [cards, placements, topics, texts, figures] = await Promise.all([
		loadCards(sql, ids),
		loadPlacements(sql, ids),
		loadTopics(sql, ids),
		loadTexts(sql, ids),
		loadFigures(sql, ids)
	]);
	const chosen = new Map<Id, Version>();
	for (const [id, versions] of texts) chosen.set(id, chooseText(versions, languageOf(id)));
	const [html, registry] = await Promise.all([
		loadStatements(
			sql,
			[...chosen.values()].filter((version) => version.isDisplayable)
		),
		// after the rows, so that it holds every record they name
		loadRegistry(sql)
	]);

	const loaded = new Map<Id, LoadedProblem>();
	for (const card of cards) {
		const places = placements.get(card.problem_id);
		if (!places) continue;
		const answerType = askedType(card.answer_type, card.requires_proof);
		const version = chosen.get(card.problem_id);
		const versions = texts.get(card.problem_id) ?? [];
		const known = topics.get(card.problem_id) ?? [];
		const body = version && html.get(version.statementId);
		loaded.set(card.problem_id, {
			id: card.problem_id,
			slug: card.slug_key,
			answerType,
			// the keys of a problem in parts belong to its parts, which have no page yet
			hasAnswer: card.has_answer && answerType !== 'proof' && answerType !== 'parts',
			difficulty: card.difficulty,
			subjects: subjectsAbove(known),
			topics: mostSpecific(known.map(({ slug, name, parent }) => ({ slug, name, parent }))),
			placements: places.map(({ rightsId, ...place }) => ({
				...place,
				rights: registry.chain({ holder: rightsId, intermediary: null, copy: null })
			})),
			languages: versions.map((entry) => entry.language),
			originalLanguage: versions.find((entry) => entry.isOriginal)?.language ?? null,
			// the read model may say that a text is displayable which has been withheld since
			text: version
				? {
						...version,
						isDisplayable: body !== undefined,
						isUsual: version === usualText(versions),
						rights: registry.chain(version.rights),
						source: registry.source(version.datasetId)
					}
				: null,
			statementHtml: body
				? resolveFigures(tieFormulas(closeUp(body, version.language)), (key) =>
						figures.get(card.problem_id)?.get(key)
					)
				: null
		});
	}
	return loaded;
}

export const policyOf = (problem: LoadedProblem): ServedPolicy =>
	problem.text?.isDisplayable ? 'full' : 'link_only';

/** The terms of the text, or those of the place where no text is on file. */
export const rightsOf = (problem: LoadedProblem, placement: Placement): Chain<Terms> =>
	problem.text?.rights ?? placement.rights;

/** What the credit of a problem is made of on the page of one of its places. */
export const creditedAt = (problem: LoadedProblem, placement: Placement): Credited => ({
	shown: placement,
	places: problem.placements,
	source: problem.text?.source ?? null
});

/** The card of a problem as it stands in one of its papers. */
export function summaryOf(problem: LoadedProblem, placement: Placement): ProblemSummary {
	const { appearance, citation } = placement;
	return {
		id: problem.id,
		slug: problem.slug,
		appearance,
		title:
			appearance.label === null
				? titleFrom(citation.title, appearance.printedLabel)
				: citation.title,
		answerType: problem.answerType,
		difficulty: problem.difficulty,
		subjects: problem.subjects,
		topics: problem.topics,
		languages: problem.languages,
		displayPolicy: policyOf(problem),
		statementLanguage: problem.text?.language ?? null,
		isDefaultText: problem.text?.isUsual ?? true,
		statementHtml: problem.statementHtml,
		attribution: listCreditOf(rightsOf(problem, placement), creditedAt(problem, placement))
	};
}

/** Rows gathered by problem, in the order they came. */
function byProblem<R extends { problem_id: Id }, T>(rows: R[], value: (row: R) => T): Map<Id, T[]> {
	const groups = new Map<Id, T[]>();
	for (const row of rows) {
		const group = groups.get(row.problem_id);
		if (group) group.push(value(row));
		else groups.set(row.problem_id, [value(row)]);
	}
	return groups;
}

async function loadCards(sql: Sql, ids: Id[]) {
	const rows = await sql`
		select c.problem_id, c.slug_key, c.answer_type::text as answer_type, c.requires_proof,
		       c.has_answer, c.difficulty::float8 as difficulty
		from vodb.problem_cards c
		where c.problem_id = any(${ids}::uuid[])`;
	return readRows('cards', rows, {
		problem_id: text,
		slug_key: text,
		answer_type: nullable(storedAnswerType),
		requires_proof: nullable(flag),
		has_answer: flag,
		difficulty: nullable(number)
	});
}

async function loadPlacements(
	sql: Sql,
	ids: Id[]
): Promise<Map<Id, (Omit<Placement, 'rights'> & { rightsId: Id | null })[]>> {
	const rows = await sql`
		select a.problem_id, coalesce(a.slug_key, p.slug_key) as slug_key, a.label::text as label,
		       case when a.label is null then a.printed_label end as printed_label,
		       a.ordinal::integer as ordinal, a.common_title as title,
		       s.slug_key as contest_slug, s.common_title as contest_name, s.year::integer as year,
		       e.name as edition, s.part, coalesce(s.rights_id, e.rights_id, c.rights_id) as rights_id,
		       c.slug_key as competition_slug, c.common_title as competition_name,
		       o.slug_key as organisation_slug, o.common_title as organisation_name,
		       (select min(l.url::text) from vodb.links l
		        where l.problem_id = a.problem_id and l.kind = 'statement'
		          and l.import_record_id = a.import_record_id) as source_url
		from vodb.appearances a
		join vodb.problem_cards p on p.problem_id = a.problem_id
		join vodb.collections c on c.id = a.collection_id
		left join vodb.sources s on s.id = a.scope_id
		left join vodb.sources e on e.id = s.edition_id
		left join vodb.organizations o on o.id = c.organization_id
		where a.problem_id = any(${ids}::uuid[])
		order by a.is_primary desc, a.label is null, a.ordinal nulls last, a.slug_key, c.slug_key`;
	const placed = readRows('appearances', rows, {
		problem_id: text,
		slug_key: text,
		label: nullable(text),
		printed_label: nullable(text),
		ordinal: nullable(number),
		title: text,
		contest_slug: nullable(text),
		contest_name: nullable(text),
		year: nullable(number),
		edition: nullable(text),
		part: nullable(text),
		rights_id: nullable(text),
		competition_slug: text,
		competition_name: text,
		organisation_slug: nullable(text),
		organisation_name: nullable(text),
		source_url: nullable(text)
	});
	return byProblem(placed, (row) => ({
		appearance: {
			competition: { slug: row.competition_slug, shortName: row.competition_name },
			organisation:
				row.organisation_slug !== null && row.organisation_name !== null
					? { slug: row.organisation_slug, shortName: row.organisation_name }
					: null,
			contest:
				row.contest_slug !== null && row.contest_name !== null && row.edition !== null
					? {
							slug: row.contest_slug,
							name: row.contest_name,
							year: row.year,
							paper: paperOf(row.edition, row.part, row.year)
						}
					: null,
			label: row.label,
			printedLabel: row.printed_label,
			ordinal: row.ordinal,
			slug: row.slug_key,
			sourceUrl: row.source_url
		},
		citation: {
			title: row.title,
			collection: row.competition_name,
			edition: row.edition ?? '',
			part: row.part ?? '',
			label: row.label ?? '',
			year: row.year
		},
		rightsId: row.rights_id
	}));
}

/** A topic with the name of the subject it belongs to. */
interface KnownTopic extends Topic {
	subject: string;
}

/**
 * The topics a search finds the problem by, the main one first. Whether they are those of a reading or the labels a
 * problem came with is for the view to say, so that a page names no topic whose list lacks the problem.
 */
async function loadTopics(sql: Sql, ids: Id[]): Promise<Map<Id, KnownTopic[]>> {
	const rows = await sql`
		select shown.problem_id, t.slug, t.title as name, p.slug as parent, subject.title as subject
		from vodb.shown_topics shown
		join vodb.topics t on t.id = shown.topic_id
		join vodb.topics subject on subject.slug = split_part(t.slug, '/', 1)
		left join vodb.topics p on p.id = t.parent_id
		where shown.problem_id = any(${ids}::uuid[])
		order by shown.ordinal, t.slug`;
	return byProblem(
		readRows('topics of problems', rows, {
			problem_id: text,
			slug: text,
			name: text,
			parent: nullable(text),
			subject: text
		}),
		({ slug, name, parent, subject }) => ({ slug, name, parent, subject })
	);
}

/** The subjects of these topics, each once. The slug of a topic begins with that of its subject. */
const subjectsAbove = (topics: KnownTopic[]): ProblemSummary['subjects'] => [
	...new Map(
		topics.map(({ slug, subject }) => [
			slug.split('/')[0],
			{ slug: slug.split('/')[0], name: subject }
		])
	).values()
];

/** Without the topics that another one of the list lies below. */
const mostSpecific = (topics: Topic[]): Topic[] =>
	topics.filter((topic) => !topics.some((other) => other.slug.startsWith(`${topic.slug}/`)));

async function loadTexts(sql: Sql, ids: Id[]): Promise<Map<Id, Version[]>> {
	const rows = await sql`
		select t.problem_id, t.statement_id, lower(t.language) as language, t.is_displayable,
		       t.is_usable, t.is_default, t.is_original, t.rights_id, t.via_rights_id, t.copy_rights_id, t.dataset_id,
		       t.retrieved_on::text as retrieved_on,
		       (select min(l.url::text) from vodb.links l
		        where l.problem_id = t.problem_id and l.kind = 'statement'
		          and l.import_record_id = t.import_record_id) as url
		from vodb.problem_texts t
		where t.problem_id = any(${ids}::uuid[])
		order by t.is_original desc, t.is_default desc, t.language`;
	return byProblem(
		readRows('texts', rows, {
			problem_id: text,
			statement_id: text,
			language: text,
			is_displayable: flag,
			is_usable: flag,
			is_default: flag,
			is_original: flag,
			rights_id: text,
			via_rights_id: nullable(text),
			copy_rights_id: text,
			dataset_id: text,
			retrieved_on: nullable(text),
			url: nullable(text)
		}),
		(row) => ({
			statementId: row.statement_id,
			language: row.language,
			isDisplayable: row.is_displayable,
			isUsable: row.is_usable,
			isDefault: row.is_default,
			isOriginal: row.is_original,
			rights: {
				holder: row.rights_id,
				intermediary: row.via_rights_id,
				copy: row.copy_rights_id
			},
			datasetId: row.dataset_id,
			retrievedOn: row.retrieved_on,
			url: row.url
		})
	);
}

/** The language asked for when that text may be shown, else the usual one. */
const chooseText = (versions: Version[], language: LanguageCode | undefined): Version =>
	versions.find((version) => version.language === language && version.isDisplayable) ??
	usualText(versions);

/**
 * The rendered statements, options included, by statement id. Row-level security has the last word:
 * a statement it hides is not in the result. One that may be read and has no HTML is an error.
 */
async function loadStatements(sql: Sql, versions: Version[]): Promise<Map<Id, string>> {
	const ids = versions.map((version) => version.statementId);
	if (ids.length === 0) return new Map();
	const rows = await sql`
		select s.id, r.html, coalesce(r.options, '[]') as options
		from vodb.statements s left join vodb.statement_renders r on r.statement_id = s.id
		where s.id = any(${ids}::uuid[])`;
	const html = new Map<Id, string>();
	const missing: Id[] = [];
	for (const row of readRows('statement renders', rows, {
		id: text,
		html: nullable(text),
		options: listOf(record({ label: text, html: nullable(text) }))
	})) {
		if (row.html === null) missing.push(row.id);
		else html.set(row.id, withOptions(row.html, row.options));
	}
	if (missing.length > 0) {
		throw new Error(
			`No rendered HTML for ${missing.length} displayable statements (${missing[0]}): ` +
				'render them and call vodb.refresh_read_model() in the transaction that imports them.'
		);
	}
	return html;
}

async function loadFigures(
	sql: Sql,
	ids: Id[]
): Promise<Map<Id, Map<string, FigureTarget | 'missing'>>> {
	const rows = await sql`
		select problem_id, key, status::text as status, code is not null as is_drawn,
		       image_sha256::text as sha256, image_type::text as type, width, height, alt
		from vodb.figures
		where problem_id = any(${ids}::uuid[]) and role = 'statement'`;
	const figures = new Map<Id, Map<string, FigureTarget | 'missing'>>();
	for (const row of readRows('figures', rows, {
		problem_id: text,
		key: text,
		status: oneOf('ok', 'unrendered', 'broken', 'missing'),
		is_drawn: flag,
		sha256: nullable(text),
		type: nullable(imageType),
		width: nullable(number),
		height: nullable(number),
		alt: nullable(text)
	})) {
		const ofProblem = figures.get(row.problem_id) ?? new Map<string, FigureTarget | 'missing'>();
		figures.set(row.problem_id, ofProblem);
		ofProblem.set(
			row.key,
			row.sha256 === null || row.type === null
				? 'missing'
				: {
						url: figureUrl(row.sha256, row.type),
						alt: row.alt ?? 'Diagram',
						kind: row.is_drawn ? 'asymptote' : 'image',
						width: row.width,
						height: row.height
					}
		);
	}
	return figures;
}
