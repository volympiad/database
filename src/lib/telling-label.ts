/** Numbers of problems that say what they are about. Pure. Judge copies this file, so it imports nothing. */

/** Papers that number their problems by subject: "C5" is the fifth of combinatorics. */
const BY_SUBJECT = /\b(?:Shortlist|Olympiad Week)\b/;

/**
 * Whether the label of a problem tells its subject. To whoever works on the problem that is a hint, as its
 * topics are: until it is solved or its topics are asked for, such a place is named by its paper alone, and
 * a link to it does not show the label.
 */
export const tellsSubject = (paper: string, label: string | null): boolean =>
	label !== null && BY_SUBJECT.test(paper) && /^\p{L}/u.test(label);
