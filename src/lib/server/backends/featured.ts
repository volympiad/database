/**
 * The problems of the day on the home page: one of each main subject, from the contests of
 * `WELL_KNOWN_COMPETITIONS`. Each backend looks up the candidates: problems with a number, a
 * difficulty, a known kind of answer and exactly one subject, an English text without a known defect or a
 * figure, and no list of answers to choose from. What is the same for both is here. Pure.
 */
import { createHash } from 'node:crypto';
import { MAIN_SUBJECTS } from '../../subjects.ts';
import type { Id } from '../../vodb-model.ts';

export interface FeaturedCandidate {
	id: Id;
	/** Slug of the competition the problem is filed under. */
	competition: string;
	/** Slug of its only subject. */
	subject: string;
	/** See `isInviting`. */
	isInviting: boolean;
}

/** In reach of somebody who is new to contests: an answer to find, no proof, of at most the first half of an AIME. */
export const isInviting = (difficulty: number, isProof: boolean): boolean =>
	!isProof && difficulty <= 3.5;

/** Bounds on the TeX source: a sentence at least, and no more than a quarter of a page's width shows at a glance. */
const MIN_LENGTH = 60;
export const FEATURED_MAX_LENGTH = 160;
/** A formula set off on a line of its own does not wrap, and long TeX is likely to be wider than the card. */
const WIDE_FORMULA = /\$\$|\$[^$]{40,}\$/;

/**
 * Whether a TeX source makes a tidy card: one paragraph of whole sentences, with its mathematics
 * marked as such. Mathematics left in plain text shows as a relation sign or as the name of a figure
 * ("ABC") outside the dollars; a numeral before the text ("B-5.") is a remnant of the paper.
 */
export function readsWell(source: string): boolean {
	const text = source.trim();
	const prose = text.replace(/\$\$?[^$]+\$\$?/g, '');
	return (
		text.length >= MIN_LENGTH &&
		text.length <= FEATURED_MAX_LENGTH &&
		/^[A-Z][a-z]*\s.*[.?$]$/.test(text) &&
		!/\\(text|begin|item)\b/.test(text) &&
		!WIDE_FORMULA.test(text) &&
		!/[=<>≤≥]|[A-Z]{3}/.test(prose)
	);
}

/** An order that looks shuffled, differs from day to day and is the same for everybody. */
const shuffled = <T>(items: T[], day: string, key: (item: T) => string): T[] =>
	items
		.map((item) => ({
			item,
			rank: createHash('sha256')
				.update(`${day} ${key(item)}`)
				.digest('hex')
		}))
		.sort((a, b) => (a.rank < b.rank ? -1 : 1))
		.map(({ item }) => item);

/**
 * One problem of each subject that has a candidate, in the order of `MAIN_SUBJECTS`. The contest
 * is drawn before the problem, so that a large contest does not crowd out the others, and no
 * contest is used twice while another is left. The problem of one subject, another one each day, is
 * inviting: four hard proofs would send a newcomer away.
 */
export function chooseFeatured(candidates: FeaturedCandidate[], day: string): Id[] {
	const used = new Set<string>();
	const inviting = candidates.filter(({ isInviting }) => isInviting);
	const [subjectOfInviting] = shuffled(
		MAIN_SUBJECTS.filter((subject) => inviting.some((candidate) => candidate.subject === subject)),
		`${day} inviting`,
		(subject) => subject
	);
	return MAIN_SUBJECTS.flatMap((subject) => {
		const ofSubject = (subject === subjectOfInviting ? inviting : candidates).filter(
			(candidate) => candidate.subject === subject
		);
		const contests = shuffled(
			[...new Set(ofSubject.map(({ competition }) => competition))],
			`${day} ${subject}`,
			(competition) => competition
		);
		const contest = contests.find((competition) => !used.has(competition)) ?? contests[0];
		if (contest === undefined) return [];
		used.add(contest);
		const [chosen] = shuffled(
			ofSubject.filter(({ competition }) => competition === contest),
			day,
			({ id }) => id
		);
		return chosen.id;
	});
}
