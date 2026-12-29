import { describe, expect, it } from 'vitest';
import { chooseFeatured, isInviting, readsWell, type FeaturedCandidate } from './featured.ts';

describe('readsWell', () => {
	it('takes a short problem in whole sentences', () => {
		expect(
			readsWell('Determine all pairs $(x,y)$ of positive integers such that $x^2y$ divides $x+y$.')
		).toBe(true);
		expect(
			readsWell(
				'Prove that every regular tetrahedron has a vertex on each of four parallel planes.'
			)
		).toBe(true);
	});

	it('leaves out what would look broken or crowd its card', () => {
		const sentence = 'Find the number of ways to seat five people at a round table';
		for (const [text, why] of [
			['Find $x+y$.', 'too short'],
			[`${sentence}, ${'and so on '.repeat(25)}.`, 'too long'],
			[`B-5. ${sentence}.`, 'the number of the paper'],
			[`${sentence}`, 'cut off'],
			[`${sentence}.\n\n${sentence}.`, 'two paragraphs'],
			[`${sentence} if a = b.`, 'mathematics in plain text'],
			[`${sentence} in triangle ABC.`, 'mathematics in plain text'],
			[`${sentence} $\\text{ in a row }$.`, 'text inside a formula'],
			[`Prove that $${'a+'.repeat(20)}a$ is an even number.`, 'a formula wider than the card'],
			[`${sentence} It has $$x+y=n$$ for some $x$.`, 'a formula on a line of its own']
		]) {
			expect(readsWell(text), why).toBe(false);
		}
	});
});

describe('chooseFeatured', () => {
	const candidate = (competition: string, subject: string, id: string): FeaturedCandidate => ({
		id: `${competition}-${subject}-${id}`,
		competition,
		subject,
		isInviting: competition === 'aime' && id === '1'
	});
	const many = ['imo', 'usamo', 'putnam', 'aime', 'apmo'].flatMap((competition) =>
		['geometry', 'algebra', 'number-theory', 'combinatorics'].flatMap((subject) =>
			['1', '2', '3'].map((id) => candidate(competition, subject, id))
		)
	);

	it('gives one problem of each subject, each from another contest', () => {
		const chosen = chooseFeatured(many, '2026-12-24').map((id) =>
			many.find((entry) => entry.id === id)!
		);
		expect(chosen.map(({ subject }) => subject)).toEqual([
			'algebra',
			'combinatorics',
			'geometry',
			'number-theory'
		]);
		expect(new Set(chosen.map(({ competition }) => competition)).size).toBe(4);
	});

	it('is the same all day, in whatever order the candidates come, and changes with the day', () => {
		const today = chooseFeatured(many, '2026-12-24');
		expect(chooseFeatured([...many].reverse(), '2026-12-24')).toEqual(today);
		expect(chooseFeatured(many, '2026-12-25')).not.toEqual(today);
	});

	// was: four proofs from 5.5 to 8.5, and nothing a newcomer could try
	it('has an inviting one every day, not always of the same subject', () => {
		const subjects = Array.from({ length: 20 }, (_, day) => {
			const chosen = chooseFeatured(many, `day ${day}`);
			expect(chosen).toHaveLength(4);
			return many.find(({ id, isInviting }) => isInviting && chosen.includes(id))?.subject;
		});
		expect(new Set(subjects).size).toBeGreaterThan(1);
		expect(subjects).not.toContain(undefined);
		expect([isInviting(3.5, false), isInviting(3.6, false), isInviting(2, true)]).toEqual([
			true,
			false,
			false
		]);
	});

	it('uses a contest twice rather than leave a subject out, and leaves out one without problems', () => {
		const few = [candidate('aime', 'algebra', '1'), candidate('aime', 'geometry', '1')];
		expect(chooseFeatured(few, '2026-12-24')).toEqual(['aime-algebra-1', 'aime-geometry-1']);
		expect(chooseFeatured([], '2026-12-24')).toEqual([]);
	});
});
