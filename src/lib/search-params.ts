/**
 * The search page keeps ALL of its state in the URL. This module is the only place that knows
 * the parameter names (`PARAM`); it turns a query string into validated filters and back.
 *
 *   q            free text
 *   competition  competition slug, repeatable
 *   from, to     edition year range
 *   topic        topic slug, repeatable
 *   topics       "all" for problems about every topic given, not any of them
 *   dmin, dmax   difficulty range, 1-10
 *   answer       kind of answer, repeatable
 *   lang         statement language
 *   sort         relevance | known | newest | oldest | easiest | hardest
 *   cursor       opaque keyset cursor
 *   problem      slug of the problem chosen from the list, shown beside it
 *   text         language the chosen problem is read in, when it is not the usual one
 *
 * Anything invalid is dropped rather than rejected, and `serializeSearch` always writes the
 * parameters in the same order, so every result page has exactly one canonical URL.
 */
import { ANSWER_KINDS, type AnswerKind } from './catalogue/answer-types.ts';
import {
	DIFFICULTY_MAX,
	DIFFICULTY_MIN,
	SORT_KEYS,
	type LanguageCode,
	type ProblemFilters,
	type ProblemSummary,
	type SortKey
} from './vodb-model.ts';

/** The problem a reader has picked from the list. */
export interface Choice {
	slug: string;
	/** Absent for the text that is shown when no language is asked for. */
	language?: LanguageCode;
}

export interface SearchState {
	filters: ProblemFilters;
	cursor: string | null;
	choice: Choice | null;
}

/** The URL parameters of a search. The filter form names its fields after them. */
export const PARAM = {
	q: 'q',
	competition: 'competition',
	yearFrom: 'from',
	yearTo: 'to',
	topic: 'topic',
	everyTopic: 'topics',
	difficultyMin: 'dmin',
	difficultyMax: 'dmax',
	answer: 'answer',
	language: 'lang',
	sort: 'sort',
	cursor: 'cursor',
	/** Of the form alone, in no address of a page: the search it was made for. */
	before: 'before',
	problem: 'problem',
	problemLanguage: 'text',
	/** Of a sheet alone: how many of the problems. */
	first: 'first'
} as const;

export const MAX_QUERY_LENGTH = 200;
const MAX_VALUES = 12;
/** The value of `PARAM.everyTopic`. */
export const EVERY_TOPIC = 'all';
// Not the years the database holds (the form shows those): only a bound on what can be a year
// at all, so that a mistyped number is dropped instead of filtering everything away.
const YEAR_MIN = 1800;
const YEAR_MAX = 2100;

// lower-case slugs of the schema: dots occur in names, slashes are the path of a topic
const SLUG = /^[a-z0-9]+(?:[-./][a-z0-9]+)*$/;
const LANGUAGE = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/;
const CURSOR = /^[A-Za-z0-9_-]{1,512}$/;

const isSlug = (value: string): value is string => SLUG.test(value);
/** Whether a text can be the code of a language: there may be no text in it. */
export const isLanguage = (value: string): value is LanguageCode => LANGUAGE.test(value);
const isAnswerKind = (value: string): value is AnswerKind =>
	ANSWER_KINDS.some(({ kind }) => kind === value);

/**
 * The accepted values of a repeatable parameter (`a=x&a=y` or `a=x,y`): lower case, without
 * repeats, sorted, and no more than MAX_VALUES of them.
 */
function values<T extends string>(
	params: URLSearchParams,
	name: string,
	accept: (value: string) => value is T
): T[] | undefined {
	const accepted = [
		...new Set(
			params
				.getAll(name)
				.flatMap((value) => value.split(','))
				.map((value) => value.trim().toLowerCase())
				.filter(accept)
		)
	]
		.sort()
		.slice(0, MAX_VALUES);
	return accepted.length > 0 ? accepted : undefined;
}

/** Without the topics that have one of the others below them: about circles is about geometry. */
export const lowestTopics = (slugs: string[]): string[] =>
	slugs.filter((slug) => !slugs.some((other) => other.startsWith(`${slug}/`)));

function integer(text: string | null, min: number, max: number): number | undefined {
	if (text === null || !/^\s*-?\d+\s*$/.test(text)) return undefined;
	const value = Number(text);
	return value >= min && value <= max ? value : undefined;
}

function decimal(text: string | null, min: number, max: number): number | undefined {
	if (text === null || !/^\s*-?\d+(\.\d+)?\s*$/.test(text)) return undefined;
	const value = Math.round(Number(text) * 10) / 10;
	return value >= min && value <= max ? value : undefined;
}

/** The language that an address asks for. */
export function languageIn(
	params: URLSearchParams,
	name: string = PARAM.language
): LanguageCode | undefined {
	const language = params.get(name)?.trim().toLowerCase();
	return language && isLanguage(language) ? language : undefined;
}

/**
 * The list a search asks for. The choice is apart, `parseChoice`, so that the server need not make
 * the list again when only the choice has changed.
 */
export function parseSearch(params: URLSearchParams): Omit<SearchState, 'choice'> {
	const filters: ProblemFilters = {};

	// control characters are no part of a word, and Postgres refuses a text with a NUL in it
	const q = (params.get(PARAM.q) ?? '')
		.replace(/[\s\p{Cc}]+/gu, ' ')
		.trim()
		.slice(0, MAX_QUERY_LENGTH)
		.trim();
	// quotes only group words: a query of nothing but quotes searches for nothing
	if (q.replace(/"/g, '').trim() !== '') filters.q = q;

	filters.competitions = values(params, PARAM.competition, isSlug);
	const topics = values(params, PARAM.topic, isSlug);
	filters.topics = topics && lowestTopics(topics);
	// of one topic there is no "all"
	if (filters.topics && filters.topics.length > 1 && params.get(PARAM.everyTopic) === EVERY_TOPIC) {
		filters.everyTopic = true;
	}

	let yearFrom = integer(params.get(PARAM.yearFrom), YEAR_MIN, YEAR_MAX);
	let yearTo = integer(params.get(PARAM.yearTo), YEAR_MIN, YEAR_MAX);
	if (yearFrom !== undefined && yearTo !== undefined && yearFrom > yearTo) {
		[yearFrom, yearTo] = [yearTo, yearFrom];
	}
	filters.yearFrom = yearFrom;
	filters.yearTo = yearTo;

	let difficultyMin = decimal(params.get(PARAM.difficultyMin), DIFFICULTY_MIN, DIFFICULTY_MAX);
	let difficultyMax = decimal(params.get(PARAM.difficultyMax), DIFFICULTY_MIN, DIFFICULTY_MAX);
	if (difficultyMin !== undefined && difficultyMax !== undefined && difficultyMin > difficultyMax) {
		[difficultyMin, difficultyMax] = [difficultyMax, difficultyMin];
	}
	filters.difficultyMin = difficultyMin;
	filters.difficultyMax = difficultyMax;

	filters.answerTypes = values(params, PARAM.answer, isAnswerKind);

	filters.language = languageIn(params);

	const sort = params.get(PARAM.sort)?.trim().toLowerCase();
	if (sort && (SORT_KEYS as readonly string[]).includes(sort)) {
		// "best match" means nothing without a query; the default sort is left implicit
		const isDefault = sort === defaultSort(filters);
		if (!isDefault && !(sort === 'relevance' && !filters.q)) filters.sort = sort as SortKey;
	}

	for (const key of Object.keys(filters) as (keyof ProblemFilters)[]) {
		if (filters[key] === undefined) delete filters[key];
	}

	const cursor = params.get(PARAM.cursor);
	return { filters, cursor: cursor && CURSOR.test(cursor) ? cursor : null };
}

export function parseChoice(params: URLSearchParams): Choice | null {
	const slug = params.get(PARAM.problem)?.trim().toLowerCase();
	if (!slug || !isSlug(slug)) return null;
	const language = languageIn(params, PARAM.problemLanguage);
	return language ? { slug, language } : { slug };
}

/** The sort a search uses when none is asked for. */
export function defaultSort({ q, competitions }: ProblemFilters): SortKey {
	if (q) return 'relevance';
	// whoever has chosen a contest wants its latest paper; everyone else is met by contests they know
	return competitions?.length ? 'newest' : 'known';
}

/** Canonical query string (without the leading `?`), empty when there is nothing to say. */
export function serializeSearch(state: Partial<SearchState>): string {
	const { filters = {}, cursor = null, choice = null } = state;
	const params = new URLSearchParams();
	// the order below is the canonical order of the parameters
	if (filters.q) params.set(PARAM.q, filters.q);
	for (const slug of filters.competitions ?? []) params.append(PARAM.competition, slug);
	if (filters.yearFrom !== undefined) params.set(PARAM.yearFrom, String(filters.yearFrom));
	if (filters.yearTo !== undefined) params.set(PARAM.yearTo, String(filters.yearTo));
	for (const slug of filters.topics ?? []) params.append(PARAM.topic, slug);
	if (filters.everyTopic && filters.topics && filters.topics.length > 1) {
		params.set(PARAM.everyTopic, EVERY_TOPIC);
	}
	if (filters.difficultyMin !== undefined) {
		params.set(PARAM.difficultyMin, String(filters.difficultyMin));
	}
	if (filters.difficultyMax !== undefined) {
		params.set(PARAM.difficultyMax, String(filters.difficultyMax));
	}
	for (const type of filters.answerTypes ?? []) params.append(PARAM.answer, type);
	if (filters.language) params.set(PARAM.language, filters.language);
	if (filters.sort && filters.sort !== defaultSort(filters)) params.set(PARAM.sort, filters.sort);
	if (cursor) params.set(PARAM.cursor, cursor);
	if (choice) params.set(PARAM.problem, choice.slug);
	if (choice?.language) params.set(PARAM.problemLanguage, choice.language);
	return params.toString();
}

/** The language to ask for to get the text a problem is shown in; absent when it is the usual one. */
export const languageToAsk = ({
	isDefaultText,
	statementLanguage
}: Pick<ProblemSummary, 'isDefaultText' | 'statementLanguage'>): LanguageCode | undefined =>
	isDefaultText ? undefined : (statementLanguage ?? undefined);

export const problemHref = (slug: string, language?: LanguageCode): string =>
	`/problem/${slug}${language ? `?${PARAM.language}=${language}` : ''}`;

export const contestHref = (slug: string, language?: LanguageCode): string =>
	`/contest/${slug}${language ? `?${PARAM.language}=${language}` : ''}`;

/** Link to a search. */
export function searchHref(state: Partial<SearchState> = {}): string {
	const query = serializeSearch(state);
	return query ? `/search?${query}` : '/search';
}

/** Link to the problems of a search in full, for a sheet. */
export function printHref(filters: ProblemFilters, first?: number): string {
	const params = new URLSearchParams(serializeSearch({ filters }));
	if (first !== undefined) params.set(PARAM.first, String(first));
	return params.size > 0 ? `/print?${params}` : '/print';
}

/** Number of filters in effect, not counting sort and paging. */
export function activeFilterCount(filters: ProblemFilters): number {
	return (
		Number(Boolean(filters.q)) +
		Number(Boolean(filters.competitions?.length)) +
		Number(filters.yearFrom !== undefined || filters.yearTo !== undefined) +
		Number(Boolean(filters.topics?.length)) +
		Number(filters.difficultyMin !== undefined || filters.difficultyMax !== undefined) +
		Number(Boolean(filters.answerTypes?.length)) +
		Number(Boolean(filters.language))
	);
}
