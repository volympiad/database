/** What a picker offers, and how it is searched: for lists of four as of hundreds. Pure. */
import { nameWords } from './name-words.ts';
import { MAIN_SUBJECTS } from './subjects.ts';
import type { Facets, TopicFacet } from './vodb-model.ts';
import { wellKnownOf } from './well-known.ts';

export interface Choice {
	value: string;
	title: string;
	/** Its name in full, shown beside the title as far as there is room. It is found by it as well. */
	name?: string;
	/** Slug of a subject: its shape stands before the title. */
	mark?: string;
	/** How many problems there are. */
	count?: number;
	/** How far below the top of a tree. */
	depth?: number;
}

export interface Heading {
	title: string;
	/** Slug of a subject: it has a shape. */
	topic?: string;
}

export interface Choices {
	all: Choice[];
	/** The headings by the place of the choice they stand above, while the list is in this order. */
	headings: ReadonlyMap<number, Heading>;
}

/** Up to this many are seen at a glance: no field to search them. */
export const GLANCE = 15;

/** The contests everybody knows first, then all others in the order given. */
export function competitionChoices(competitions: Facets['competitions']): Choices {
	const choiceOf = ({ slug, shortName, name }: Facets['competitions'][number]): Choice => ({
		value: slug,
		title: shortName,
		...(name === shortName ? {} : { name })
	});
	const known = wellKnownOf(competitions);
	const others = competitions.filter((entry) => !known.includes(entry));
	const isParted = known.length > 0 && others.length > 0;
	return {
		all: [...known, ...others].map(choiceOf),
		headings: new Map(
			isParted
				? [
						[0, { title: 'Popular' }],
						[known.length, { title: 'All contests' }]
					]
				: []
		)
	};
}

/**
 * The great topics, each with its shape, the main ones first; then what is below each of them as a tree, with the
 * great topic for a heading.
 */
export function topicChoices(topics: TopicFacet[]): Choices {
	const childrenOf = (parent: string) => topics.filter((topic) => topic.parent === parent);
	const below = (topic: TopicFacet, depth: number): Choice[] => [
		{ value: topic.slug, title: topic.name, count: topic.problemCount, depth },
		...childrenOf(topic.slug).flatMap((child) => below(child, depth + 1))
	];
	const subjects = subjectsFirst(topics);
	const all: Choice[] = subjects.map(({ slug, name, problemCount }) => ({
		value: slug,
		title: name,
		mark: slug,
		count: problemCount
	}));
	const headings = new Map<number, Heading>();
	for (const { slug, name } of subjects) {
		const choices = childrenOf(slug).flatMap((topic) => below(topic, 0));
		if (choices.length > 0) headings.set(all.length, { title: name, topic: slug });
		all.push(...choices);
	}
	return { all, headings };
}

function subjectsFirst(topics: TopicFacet[]): TopicFacet[] {
	const subjects = topics.filter(({ parent }) => parent === null);
	return [
		...MAIN_SUBJECTS.flatMap((slug) => subjects.find((subject) => subject.slug === slug) ?? []),
		...subjects.filter(({ slug }) => !MAIN_SUBJECTS.includes(slug))
	];
}

/** Whether one of the words begins so. */
const begins = (words: string[], part: string) => words.some((word) => word.startsWith(part));

/**
 * Sorts out the choices whose names answer to what was typed: "bulg tst" finds "Bulgaria JBMO TST",
 * "amc12" finds "AMC 12". The very title comes first, then those that begin with it.
 */
export function search(
	choices: readonly Choice[],
	typed: string
): { found: Choice[]; others: Choice[] } {
	const asked = nameWords(typed);
	const start = asked.join('');
	/** 0: the title itself; 1: begins with it; 2: has its words; null: does not answer. */
	const rankOf = ({ title, name = '' }: Choice): 0 | 1 | 2 | null => {
		const words = nameWords(title);
		const whole = words.join('');
		if (whole === start) return 0;
		if (whole.startsWith(start)) return 1;
		const all = [...words, ...nameWords(name)];
		return asked.every((part) => begins(all, part)) ? 2 : null;
	};
	const ranks: [Choice[], Choice[], Choice[]] = [[], [], []];
	const others: Choice[] = [];
	for (const choice of choices) {
		const rank = rankOf(choice);
		(rank === null ? others : ranks[rank]).push(choice);
	}
	return { found: ranks.flat(), others };
}
