import { expect, it } from 'vitest';
import { currentOf, nav } from './site.ts';

const current = (path: string) =>
	nav.flatMap((item) => {
		const state = currentOf(item, path);
		return state ? [`${item.title}: ${state}`] : [];
	});

it('marks the menu item of the page, and the one a page belongs to', () => {
	expect(current('/competitions')).toEqual(['Contests: page']);
	for (const path of ['/competition/imo', '/contest/imo-1988', '/problem/imo-1988-6']) {
		expect(current(path)).toEqual(['Contests: true']);
	}
	expect(current('/search')).toEqual(['Search: page']);
	expect(current('/')).toEqual([]);
	expect(current('/rights')).toEqual([]);
});
