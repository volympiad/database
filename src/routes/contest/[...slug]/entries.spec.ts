import { describe, expect, it } from 'vitest';
import type { ContestEntry } from '#lib/vodb-model.ts';
import { inOrder, sharedCredit } from './entries.ts';

describe('the order of a paper', () => {
	/** "4" is a number of ours, "(5)" one that only the source gives, "?" none. */
	const entryOf = (mark: string): ContestEntry => {
		const given = /^\((.*)\)$/.exec(mark)?.[1] ?? null;
		const label = given === null && mark !== '?' ? mark : null;
		const problem = { id: mark, appearance: { label, printedLabel: given } };
		return { label, ordinal: null, problem, hasAnswer: false } as unknown as ContestEntry;
	};
	const orderOf = (marks: string, fullCount: number | null = null) => {
		const entries = marks.split(' ').map(entryOf);
		const { numbered, unnumbered } = inOrder({ entries, fullCount });
		return [numbered.map(({ label }) => label).join(' '), unnumbered.length];
	};

	it('takes the numbers of the source where they complete ours', () => {
		expect(orderOf('1 2 3 4 6 (5)', 6)).toEqual(['1 2 3 4 5 6', 0]);
		expect(orderOf('1 2 3 4 6 (5) ?')).toEqual(['1 2 3 4 5 6', 1]);
		expect(orderOf('9 10 (11)', 11)).toEqual(['9 10 11', 0]);
		expect(orderOf('(1) (2) (3)')).toEqual(['1 2 3', 0]);
	});

	it('leaves them where they count something else', () => {
		// a round, whose problems begin with 1 again
		expect(orderOf('1 2 4 (1) (3)')).toEqual(['1 2 4', 2]);
		expect(orderOf('4 (1) (1) (2)')).toEqual(['4', 3]);
		// all years together
		expect(orderOf('1 2 3 (235)')).toEqual(['1 2 3', 1]);
		expect(orderOf('1 2 3 (4)', 3)).toEqual(['1 2 3', 1]);
		// the topics of a shortlist, the grade
		expect(orderOf('A1 A2 C1 (4)')).toEqual(['A1 A2 C1', 1]);
		expect(orderOf('11.1 11.6 (4)', 8)).toEqual(['11.1 11.6', 1]);
	});
});

it('shares the credit that most of the texts have', () => {
	expect(sharedCredit(['© A.', '© A.'])).toBe('© A.');
	expect(sharedCredit(['© A. Topics by B.', '© A.', '© C.', '© A.'])).toBe('© A.');
});

it('shares none where no two are the same, or a text would seem to have it', () => {
	expect(sharedCredit([])).toBeNull();
	expect(sharedCredit(['© A.'])).toBeNull();
	expect(sharedCredit(['© A.', '© B.'])).toBeNull();
	expect(sharedCredit(['© A.', '© A.', null])).toBeNull();
});
