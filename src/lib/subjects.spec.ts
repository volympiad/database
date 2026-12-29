import { expect, it } from 'vitest';
import { subjectsOf } from './subjects.ts';

const topic = (slug: string, problemCount: number) => ({
	slug,
	name: slug,
	parent: slug.includes('/') ? slug.slice(0, slug.lastIndexOf('/')) : null,
	problemCount
});

it('gives the main subjects in their order with their largest topics, and the others by size', () => {
	const { main, other } = subjectsOf([
		topic('logic', 3),
		topic('calculus', 9),
		topic('geometry', 50),
		topic('algebra', 20),
		...[4, 9, 1, 7, 8].map((count) => topic(`geometry/t${count}`, count)),
		// two levels down: it is counted in its parent and not named beside it
		topic('geometry/t9/deep', 9)
	]);
	expect(main.map(({ slug, topics }) => [slug, topics.map((entry) => entry.slug)])).toEqual([
		['algebra', []],
		['geometry', ['geometry/t9', 'geometry/t8', 'geometry/t7', 'geometry/t4']]
	]);
	expect(other.map(({ slug }) => slug)).toEqual(['calculus', 'logic']);
});
