import { describe, expect, it } from 'vitest';
import { competitionChoices, search, topicChoices } from './choices.ts';

const contest = (slug: string, shortName: string, name = shortName) => ({
	slug,
	shortName,
	name,
	organisation: null
});
const topic = (slug: string, name: string) => ({
	slug,
	name,
	parent: slug.includes('/') ? slug.slice(0, slug.lastIndexOf('/')) : null,
	problemCount: 1200
});

describe('the contests to choose from', () => {
	it('begin with those everybody knows, and have each once', () => {
		const { all, headings } = competitionChoices([
			contest('abel', 'Abel'),
			contest('aime', 'AIME', 'American Invitational Mathematics Examination'),
			contest('imo', 'IMO'),
			contest('zhautykov', 'Zhautykov')
		]);
		expect(all.map(({ value }) => value)).toEqual(['imo', 'aime', 'abel', 'zhautykov']);
		expect([...headings]).toEqual([
			[0, { title: 'Popular' }],
			[2, { title: 'All contests' }]
		]);
		expect(all[1].name).toBe('American Invitational Mathematics Examination');
		expect(all[0]).toEqual({ value: 'imo', title: 'IMO' });
	});

	it('have no headings when they are all of one sort', () => {
		expect(competitionChoices([contest('imo', 'IMO')]).headings.size).toBe(0);
		expect(competitionChoices([contest('abel', 'Abel')]).headings.size).toBe(0);
	});
});

describe('the topics to choose from', () => {
	const topics = [
		topic('algebra', 'Algebra'),
		topic('calculus', 'Calculus'),
		topic('geometry', 'Geometry'),
		topic('calculus/limits', 'Limits'),
		topic('geometry/circles', 'Circles'),
		topic('geometry/circles/tangents', 'Tangents'),
		topic('geometry/vectors', 'Vectors')
	];

	// was: a filter "Subject" with the great topics, and one "Topic" with the others
	it('begin with the great ones, the main four before the others, each with its shape', () => {
		const { all } = topicChoices([topic('calculus', 'Calculus'), ...topics.slice(2, 5), topics[0]]);
		expect(all.slice(0, 3).map(({ value }) => value)).toEqual(['algebra', 'geometry', 'calculus']);
		expect(all[1]).toEqual({ value: 'geometry', title: 'Geometry', mark: 'geometry', count: 1200 });
	});

	it('go on with what is below each of these, under its name', () => {
		const { all, headings } = topicChoices(topics);
		expect(all.slice(3).map(({ value, depth }) => [value, depth])).toEqual([
			['geometry/circles', 0],
			['geometry/circles/tangents', 1],
			['geometry/vectors', 0],
			['calculus/limits', 0]
		]);
		expect([...headings]).toEqual([
			[3, { title: 'Geometry', topic: 'geometry' }],
			[6, { title: 'Calculus', topic: 'calculus' }]
		]);
		expect(all[3].count).toBe(1200);
	});
});

describe('finding a choice', () => {
	const found = (titles: string[], typed: string) =>
		search(
			titles.map((title) => ({ value: title, title })),
			typed
		).found.map(({ title }) => title);

	it.each([
		['bulg tst', 'Bulgaria JBMO TST'],
		['TST bulgaria', 'Bulgaria JBMO TST'],
		['amc12', 'AMC 12'],
		['AMC 12', 'AMC 12'],
		['cono-sur', 'Peru Cono Sur MO TST'],
		['kurschak', 'Kürschák'],
		['московская', 'Московская олимпиада'],
		['  ', 'AIME']
	])('%s finds %s', (typed, title) => {
		expect(found([title], typed)).toEqual([title]);
	});

	it.each([
		['garia', 'Bulgaria TST'],
		['amc 10', 'AMC 12'],
		['bulgaria imo', 'Bulgaria TST']
	])('%s does not find %s', (typed, title) => {
		expect(found([title], typed)).toEqual([]);
	});

	it('goes by the full name as well', () => {
		const { all } = competitionChoices([contest('rmm', 'RMM', 'Romanian Master of Mathematics')]);
		expect(search(all, 'romanian mas').found).toHaveLength(1);
	});

	it('puts the title itself first, then those that begin with it, and loses none', () => {
		const titles = ['Albania IMO TST', 'IMO Shortlist', 'AIME', 'Kenya IMO TST', 'IMO'];
		expect(found(titles, 'imo')).toEqual([
			'IMO',
			'IMO Shortlist',
			'Albania IMO TST',
			'Kenya IMO TST'
		]);
		const choices = titles.map((title) => ({ value: title, title }));
		expect(search(choices, 'imo').others.map(({ title }) => title)).toEqual(['AIME']);
	});
});
