import { expect, it } from 'vitest';
import type { ProblemFilters } from '#lib/vodb-model.ts';
import { missingYears } from './missing-years.ts';

const contest = (slug: string, shortName: string) => ({
	...{ slug, shortName, name: shortName },
	organisation: null
});
const facets = { competitions: [contest('imo', 'IMO'), contest('rmm', 'RMM')] };
const titleFor = (filters: ProblemFilters) => missingYears(filters, facets)?.title;

// was: "No problems found. Remove a filter." to somebody who had set none
it('says that a contest has nothing of a year, and leads to the years it has', () => {
	expect(missingYears({ competitions: ['imo'], yearFrom: 1980, yearTo: 1980 }, facets)).toEqual({
		title: 'No IMO problems from 1980',
		contests: [{ name: 'IMO: all years', href: '/competition/imo' }]
	});
	const imo = { competitions: ['imo'] };
	expect(titleFor({ ...imo, yearFrom: 1940, yearTo: 1945 })).toBe('No IMO problems from 1940–1945');
	expect(titleFor({ ...imo, yearFrom: 2030, sort: 'oldest' })).toBe('No IMO problems from 2030');
	expect(titleFor({ ...imo, yearTo: 1950 })).toBe('No IMO problems up to 1950');
	const both = { competitions: ['rmm', 'imo'], yearFrom: 1950, yearTo: 1950 };
	expect(titleFor(both)).toBe('No IMO or RMM problems from 1950');
});

it('says so only where nothing else was asked for', () => {
	const year = { yearFrom: 1980, yearTo: 1980 };
	expect(titleFor({ competitions: ['imo'], ...year, q: 'circle' })).toBeUndefined();
	expect(titleFor({ competitions: ['imo'], ...year, topics: ['geometry'] })).toBeUndefined();
	expect(titleFor({ competitions: ['imo'] })).toBeUndefined();
	expect(titleFor(year)).toBeUndefined();
});
