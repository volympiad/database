import { expect, it } from 'vitest';
import { activeFilters, changedHref, searchName, topicSwitch } from './active-filters.ts';

const facets = {
	competitions: [{ slug: 'amc10', shortName: 'AMC 10', name: 'AMC 10', organisation: null }],
	topics: [{ slug: 'geometry', name: 'Geometry', parent: null, problemCount: 1 }]
};

it('names every filter and links to the search without it', () => {
	const filters = {
		q: 'circle',
		competitions: ['aime', 'amc10'],
		topics: ['geometry'],
		yearFrom: 2010,
		yearTo: 2015,
		difficultyMax: 4,
		answerTypes: ['integer' as const],
		language: 'en'
	};
	const found = activeFilters(filters, facets);
	expect(found.map(({ label }) => label)).toEqual([
		'“circle”',
		'aime', // of a competition that is not held there is only the slug
		'AMC 10',
		'Geometry',
		'Years 2010–2015',
		'Difficulty up to 4',
		'Integer',
		'English'
	]);
	const rest = 'from=2010&to=2015&topic=geometry&dmax=4&answer=integer&lang=en';
	expect(found[0].href).toBe(`/search?competition=aime&competition=amc10&${rest}`);
	expect(found[1].href).toBe(`/search?q=circle&competition=amc10&${rest}`);
	expect(found[4].href).toBe(
		'/search?q=circle&competition=aime&competition=amc10&topic=geometry&dmax=4&answer=integer&lang=en'
	);
});

it('says whether several values are all asked for, or any', () => {
	const jointsOf = (filters: Parameters<typeof activeFilters>[0]) =>
		activeFilters(filters, facets).map(({ joint }) => joint);
	const topics = ['algebra', 'geometry'];
	expect(jointsOf({ topics, competitions: ['aime', 'amc10'] })).toEqual([
		undefined,
		'or',
		undefined,
		'or'
	]);
	expect(jointsOf({ topics, everyTopic: true })).toEqual([undefined, 'and']);
	expect(activeFilters({ topics }, facets)[1].topic).toBe('geometry');
});

it('leads from any of several topics to all of them, and back', () => {
	const topics = ['algebra', 'geometry'];
	expect(topicSwitch({ q: 'circle', topics })).toEqual({
		label: 'Match all topics',
		href: '/search?q=circle&topic=algebra&topic=geometry&topics=all'
	});
	expect(topicSwitch({ topics, everyTopic: true })).toEqual({
		label: 'Match any topic',
		href: '/search?topic=algebra&topic=geometry'
	});
	expect(topicSwitch({ topics: ['algebra'] })).toBeNull();
});

it('leaves the words that were typed when a filter beside them goes, and only then', () => {
	const asked = { q: 'amc 10 geometry triangle', difficultyMax: 4 };
	const filters = {
		q: 'triangle',
		competitions: ['amc10'],
		topics: ['geometry'],
		difficultyMax: 4
	};
	const found = activeFilters(filters, facets, asked).map(({ label, href }) => [label, href]);
	expect(found).toEqual([
		['“triangle”', '/search?competition=amc10&topic=geometry&dmax=4'],
		['AMC 10', '/search?q=triangle&topic=geometry&dmax=4'],
		['Geometry', '/search?q=triangle&competition=amc10&dmax=4'],
		['Difficulty up to 4', '/search?q=amc+10+geometry+triangle']
	]);
});

it('names one year once', () => {
	expect(activeFilters({ yearFrom: 2020, yearTo: 2020 }, facets)[0].label).toBe('Year 2020');
});

it('keeps the order of the list, unless it is the order that is left anyway', () => {
	const hrefOf = (sort: 'known' | 'oldest') => activeFilters({ q: 'circle', sort }, facets)[0].href;
	expect(hrefOf('oldest')).toBe('/search?sort=oldest');
	expect(hrefOf('known')).toBe('/search');
	expect(activeFilters({}, facets)).toEqual([]);
});

it('changes a filter that the words were read as by setting all of them by hand', () => {
	const asked = { q: 'amc 10 triangle', yearFrom: 2010 };
	const filters = { q: 'triangle', competitions: ['amc10'], yearFrom: 2010 };
	expect(changedHref(filters, asked, { competitions: undefined })).toBe(
		'/search?q=triangle&from=2010'
	);
	// what was set by hand changes alone, and the words stay as they were typed
	expect(changedHref(filters, asked, { yearFrom: 2020 })).toBe(
		'/search?q=amc+10+triangle&from=2020'
	);
});

// was: a printed sheet by the name of "Problems"
it('names a search by all that it asks for', () => {
	const filters = { competitions: ['amc10'], topics: ['geometry'], yearFrom: 1990, yearTo: 1999 };
	expect(searchName(filters, facets)).toBe('AMC 10, Geometry, 1990–1999');
	expect(searchName({ q: 'circle', difficultyMin: 3 }, facets)).toBe('“circle”, difficulty from 3');
	expect(searchName({ difficultyMin: 3, difficultyMax: 4 }, facets)).toBe('Difficulty 3–4');
	expect(searchName({ sort: 'newest' }, facets)).toBe('');
});
