/**
 * How a query may go on while it is typed: "usa" to the contests that begin so, "aime 20" to the
 * papers, "cyc quad" to the topic. What is already a name is kept and what follows completes it, so
 * that "usamo geo" suggests the geometry of the USAMO. Pure.
 */
import { paperSize } from '../../labels.ts';
import { searchHref } from '../../search-params.ts';
import type { ProblemFilters, Suggestion } from '../../vodb-model.ts';
import { WELL_KNOWN_COMPETITIONS } from '../../well-known.ts';
import { inYears } from './browse-order.ts';
import type { DirectoryEntries } from './directory.ts';
import { NOTHING_READ, withReading, type QueryReading, type ReadQuery } from './query-reading.ts';
import { inWords, yearAlone, type NamesOf } from './query-words.ts';
import { plainWords, type TopicNames } from './topic-names.ts';

const MAX_SUGGESTIONS = 8;
const MAX_OF_A_KIND = 4;
/** One letter begins too many names. */
const MIN_LETTERS = 2;

/**
 * How well a name answers to what was typed: 0 the very name, 1 it begins so, 2 its words begin so,
 * in any order; `null` not at all.
 */
function rankOf(name: string[], typed: string[]): 0 | 1 | 2 | null {
	const [whole, start] = [name.join(''), typed.join('')];
	if (whole === start) return 0;
	if (whole.startsWith(start)) return 1;
	const left = [...name];
	for (const word of typed) {
		const at = left.findIndex((other) => other.startsWith(word));
		if (at === -1) return null;
		left.splice(at, 1);
	}
	return 2;
}

/** The best rank of any of the names. */
function bestOf(names: string[][], typed: string[]): number | null {
	const ranks = names.flatMap((name) => rankOf(name, typed) ?? []);
	return ranks.length > 0 ? Math.min(...ranks) : null;
}

/** What was typed after a name or before it; nothing when it is not there, or is all there is. */
function aroundName(name: string[], typed: string[]): string[][] {
	const isAt = (from: number) => name.every((word, index) => word === typed[from + index]);
	const last = typed.length - name.length;
	if (last < 1) return [];
	return [
		...(isAt(0) ? [typed.slice(name.length)] : []),
		...(isAt(last) ? [typed.slice(0, last)] : [])
	];
}

type Named = Exclude<Suggestion['kind'], 'words'>;

interface Candidate extends Suggestion {
	kind: Named;
	rank: number;
	/** Decides between equal ranks: the higher the earlier. */
	weight: number;
}

export function createSuggestions(
	{ competitions, papers, topics }: DirectoryEntries,
	topicNames: TopicNames,
	read: ReadQuery,
	namesOf: NamesOf
): (typed: string, filters: ProblemFilters) => Suggestion[] {
	const contests = competitions.map((entry) => ({
		...entry,
		// a name of some years only is not what a contest is called
		words: entry.names
			.filter(({ yearFrom, yearTo }) => yearFrom === null && yearTo === null)
			.map(({ name }) => plainWords(name)),
		weight: WELL_KNOWN_COMPETITIONS.includes(entry.slug)
			? 1e6 - WELL_KNOWN_COMPETITIONS.indexOf(entry.slug)
			: entry.problemCount
	}));
	const papersOf = Map.groupBy(
		papers.map((entry) => ({ ...entry, words: entry.names.map(plainWords) })),
		({ competition }) => competition
	);
	const nameOfTopic = new Map(topics.map(({ slug, name }) => [slug, name]));

	function contestsAnd(head: QueryReading, tail: string[], filters: ProblemFilters): Candidate[] {
		if (head.competitions.length > 0) return [];
		const range = withReading({}, head);
		const isHeld = (slug: string) =>
			head.years === null || papersOf.get(slug)?.some(({ year }) => inYears(year, range));
		return contests.flatMap(({ slug, shortName, name, words, weight }) => {
			const rank = bestOf(words, tail);
			if (rank === null || !isHeld(slug)) return [];
			const reading = { ...head, competitions: [slug] };
			return {
				kind: 'competition' as const,
				name: namesOf(reading).join(' · '),
				detail: name === shortName ? null : name,
				href: searchHref({ filters: inWords(filters, reading, namesOf, read) }),
				rank,
				weight
			};
		});
	}

	function topicsAnd(head: QueryReading, tail: string[], filters: ProblemFilters): Candidate[] {
		return topicNames.all.flatMap(({ topic, names, parts }) => {
			const rank = bestOf([...names, ...parts], tail);
			if (rank === null || head.topics.includes(topic.slug)) return [];
			const reading = {
				...head,
				topics: [...head.topics, topic.slug],
				everyTopic: head.topics.length > 0
			};
			const subject = nameOfTopic.get(topic.slug.split('/')[0]) ?? null;
			return {
				kind: 'topic' as const,
				name: namesOf(reading).join(' · '),
				detail: subject === topic.name ? null : subject,
				href: searchHref({ filters: inWords(filters, reading, namesOf, read) }),
				rank,
				weight: topic.problemCount
			};
		});
	}

	/** The papers of the contests whose name begins or ends what was typed. */
	function papersNamed(typed: string[]): Candidate[] {
		return contests.flatMap(({ slug, words }) => {
			const rests = words.flatMap((name) => aroundName(name, typed));
			return (papersOf.get(slug) ?? []).flatMap((paper) => {
				if (!rests.some((rest) => bestOf(paper.words, rest) !== null)) return [];
				return {
					kind: 'paper' as const,
					name: paper.title,
					detail: paperSize(paper),
					href: `/contest/${paper.slug}`,
					rank: 1,
					weight: paper.year ?? 0
				};
			});
		});
	}

	/** A query that names a topic or only a year is not looked for in the texts, unless it is quoted. */
	function theWords(typed: string, filters: ProblemFilters): Suggestion[] {
		const text = typed.trim();
		const reading = read(text, filters);
		if (!reading || reading.rest !== '') return [];
		if (reading.topics.length === 0 && yearAlone(reading) === null) return [];
		return [
			{
				kind: 'words',
				name: `“${text}”`,
				detail: 'in the text of a problem',
				href: searchHref({ filters: { ...filters, q: `"${text}"` } })
			}
		];
	}

	return (typed, filters) => {
		const words = plainWords(typed);
		if (typed.includes('"') || words.join('').length < MIN_LETTERS) return [];
		// the filters it is typed beside stay; the query itself is what is being typed
		const beside = { ...filters, q: undefined };
		const candidates = papersNamed(words);
		for (let at = 0; at < words.length; at++) {
			const head = at === 0 ? NOTHING_READ : read(words.slice(0, at).join(' '), beside);
			if (!head || head.rest !== '') continue;
			const tail = words.slice(at);
			if (tail.join('').length < MIN_LETTERS) continue;
			const found = [...contestsAnd(head, tail, beside), ...topicsAnd(head, tail, beside)];
			// one name for all of it comes before two for its parts
			candidates.push(
				...found.map((entry) => ({ ...entry, rank: entry.rank + (at === 0 ? 0 : 1) }))
			);
		}
		const best = new Map<string, Candidate>();
		for (const candidate of candidates) {
			const known = best.get(candidate.href);
			if (!known || candidate.rank < known.rank) best.set(candidate.href, candidate);
		}
		const shown: Record<string, number> = {};
		const last = theWords(typed, beside);
		const names = [...best.values()]
			.sort(
				(a, b) =>
					a.rank - b.rank || compareKinds(a, b) || b.weight - a.weight || (a.name < b.name ? -1 : 1)
			)
			.filter(({ kind }) => (shown[kind] = (shown[kind] ?? 0) + 1) <= MAX_OF_A_KIND)
			.slice(0, MAX_SUGGESTIONS - last.length)
			.map(({ kind, name, detail, href }) => ({ kind, name, detail, href }));
		return [...names, ...last];
	};
}

/** Of equal matches first the contests, then their papers, then the topics. */
const KINDS: Named[] = ['competition', 'paper', 'topic'];
const compareKinds = (a: Candidate, b: Candidate) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind);
