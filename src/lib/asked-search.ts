/**
 * A search as it was asked for, and what it means. The address keeps the words as they were typed and
 * the filters that were set by hand; the filters that the words are read as (`understand` in
 * `#lib/server/vodb.ts`) are shown and searched with, and go with the words. So the next thing typed is
 * not looked for inside the last one. Pure.
 */
import { PARAM, parseSearch, serializeSearch } from './search-params.ts';
import type { ProblemFilters } from './vodb-model.ts';

/** What the words of a search are read as, with its other filters. */
type Understand = (asked: ProblemFilters) => Promise<ProblemFilters>;

/** The filters; two of them are said with two values. */
const FILTERS = [
	['competitions'],
	['yearFrom', 'yearTo'],
	['topics', 'everyTopic'],
	['difficultyMin', 'difficultyMax'],
	['answerTypes'],
	['language'],
	['sort']
] as const satisfies (keyof ProblemFilters)[][];

const isSameFilter = (
	a: ProblemFilters,
	b: ProblemFilters,
	keys: (typeof FILTERS)[number]
): boolean => keys.every((key) => String(a[key]) === String(b[key]));

export const isSameSearch = (a: ProblemFilters, b: ProblemFilters): boolean =>
	serializeSearch({ filters: a }) === serializeSearch({ filters: b });

/**
 * A search without the filters that its own words take the place of: they would do nothing, and come
 * back with the next words. A topic is narrowed by words and not replaced.
 */
export function effective(asked: ProblemFilters, meaning: ProblemFilters): ProblemFilters {
	const kept = { ...asked };
	for (const keys of FILTERS) {
		if (keys[0] === 'topics' || isSameFilter(asked, meaning, keys)) continue;
		for (const key of keys) delete kept[key];
	}
	return kept;
}

/**
 * What a sent form asks for, that was made for the search `before`. It shows the filters read from the
 * words beside those set by hand and sends all of them. With other words, those that were read go; when
 * a filter that was read has been changed by hand, all of them are now set by hand and the words are
 * done with.
 */
async function askedByForm(
	sent: ProblemFilters,
	before: ProblemFilters,
	understand: Understand
): Promise<ProblemFilters> {
	const shown = await understand(before);
	const asked: ProblemFilters = { ...before, q: sent.q };
	for (const keys of FILTERS) {
		if (isSameFilter(sent, shown, keys)) continue;
		for (const key of keys) Object.assign(asked, { [key]: sent[key] });
	}
	if (sent.q !== before.q) return asked;
	const byHand = { ...sent, q: shown.q };
	return isSameSearch(await understand(asked), byHand) ? asked : byHand;
}

/** The search in an address, or in that of a sent form. */
export async function readSearch(
	params: URLSearchParams,
	understand: Understand
): Promise<{ asked: ProblemFilters; meaning: ProblemFilters }> {
	const { filters } = parseSearch(params);
	const before = params.get(PARAM.before);
	const asked =
		before === null
			? filters
			: await askedByForm(filters, parseSearch(new URLSearchParams(before)).filters, understand);
	const meaning = await understand(asked);
	return { asked: effective(asked, meaning), meaning };
}
