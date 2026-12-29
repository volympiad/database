/** The subjects a visitor can browse by, taken from the topics the search offers. Pure. */
import type { TopicFacet } from './vodb-model.ts';

/** The four subjects of olympiad mathematics. Each has a shape and a color, see `SubjectMark`. */
export const MAIN_SUBJECTS = ['algebra', 'combinatorics', 'geometry', 'number-theory'];

/** How many topics are named below a subject; the search offers the rest. */
const TOPICS_SHOWN = 4;

export interface Subject extends TopicFacet {
	/** Its largest topics. */
	topics: TopicFacet[];
}

/** The main subjects with their largest topics, and the other subjects, largest first. */
export function subjectsOf(topics: TopicFacet[]): { main: Subject[]; other: TopicFacet[] } {
	const childrenOf = (parent: string | null) =>
		topics
			.filter((topic) => topic.parent === parent)
			.sort((a, b) => b.problemCount - a.problemCount);
	const subjects = childrenOf(null);
	return {
		main: MAIN_SUBJECTS.flatMap((slug) => {
			const subject = subjects.find((topic) => topic.slug === slug);
			return subject ? { ...subject, topics: childrenOf(slug).slice(0, TOPICS_SHOWN) } : [];
		}),
		other: subjects.filter((topic) => !MAIN_SUBJECTS.includes(topic.slug))
	};
}
