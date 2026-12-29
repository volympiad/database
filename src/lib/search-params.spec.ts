import { describe, expect, it } from 'vitest';
import {
	activeFilterCount,
	defaultSort,
	languageToAsk,
	parseChoice,
	parseSearch,
	problemHref,
	searchHref,
	serializeSearch
} from './search-params.ts';

const parse = (query: string) => parseSearch(new URLSearchParams(query));

describe('parseSearch', () => {
	it('returns no filters for an empty query string', () => {
		expect(parse('')).toEqual({ filters: {}, cursor: null });
	});

	it('reads every filter', () => {
		const { filters, cursor } = parse(
			'q=triangle+area&competition=amc10&competition=aime&from=2005&to=2010&topic=geometry' +
				'&dmin=1.5&dmax=4&answer=integer&lang=en&sort=hardest&cursor=abc_DEF-123'
		);
		expect(filters).toEqual({
			q: 'triangle area',
			competitions: ['aime', 'amc10'],
			yearFrom: 2005,
			yearTo: 2010,
			topics: ['geometry'],
			difficultyMin: 1.5,
			difficultyMax: 4,
			answerTypes: ['integer'],
			language: 'en',
			sort: 'hardest'
		});
		expect(cursor).toBe('abc_DEF-123');
	});

	it('asks for every topic only where there are several', () => {
		expect(parse('topic=algebra&topic=geometry&topics=all').filters).toEqual({
			topics: ['algebra', 'geometry'],
			everyTopic: true
		});
		for (const query of ['topic=algebra&topics=all', 'topics=all']) {
			expect(parse(query).filters.everyTopic, query).toBeUndefined();
		}
		expect(parse('topic=algebra&topic=geometry&topics=any').filters.everyTopic).toBeUndefined();
		const filters = { topics: ['algebra', 'geometry'], everyTopic: true };
		expect(searchHref({ filters })).toBe('/search?topic=algebra&topic=geometry&topics=all');
		expect(searchHref({ filters: { ...filters, topics: ['algebra'] } })).toBe(
			'/search?topic=algebra'
		);
	});

	// a form without script sends the subject along with the topic chosen below it
	it('takes a topic for itself, and not for the subject it is in', () => {
		expect(parse('topic=geometry&topic=geometry/circles').filters.topics).toEqual([
			'geometry/circles'
		]);
		expect(parse('topic=geometry&topic=geometry/circles&topics=all').filters).toEqual({
			topics: ['geometry/circles']
		});
		expect(parse('topic=algebra&topic=geometry/circles').filters.topics).toHaveLength(2);
	});

	// was: `?q="` listed every problem as "matching 1 filter"
	it('drops a query that holds nothing to search for', () => {
		for (const query of ['q=%22', 'q=%22%22', 'q=+%22+%22+', 'q=%22+%22%22']) {
			expect(parse(query), query).toEqual({ filters: {}, cursor: null });
			expect(activeFilterCount(parse(query).filters)).toBe(0);
		}
		// quotes around words are kept
		expect(parse('q=%22right+triangle%22').filters).toEqual({ q: '"right triangle"' });
	});

	// was: `?q=%00` answered 500 on Postgres
	it('reads control characters in the text query as spaces', () => {
		expect(parse('q=%00').filters).toEqual({});
		expect(parse('q=%00two%00%07words%1F').filters.q).toBe('two words');
	});

	it('drops the empty fields a submitted form carries', () => {
		expect(parse('q=&competition=&from=&to=&topic=&dmin=&dmax=&answer=&lang=&sort=')).toEqual({
			filters: {},
			cursor: null
		});
	});

	it('trims, collapses and caps the text query', () => {
		expect(parse('q=++two+++words++').filters.q).toBe('two words');
		expect(parse(`q=${'x'.repeat(500)}`).filters.q).toHaveLength(200);
	});

	it('drops values that are not valid instead of failing', () => {
		const { filters, cursor } = parse(
			'competition=AMC%2010!&topic=<script>&from=abc&to=99999&dmin=-1&dmax=11&answer=essay' +
				'&lang=english!&sort=random&cursor=not a cursor'
		);
		expect(filters).toEqual({});
		expect(cursor).toBeNull();
	});

	it('accepts comma separated and repeated values, deduplicated and sorted', () => {
		expect(parse('competition=amc12,amc10&competition=amc10').filters.competitions).toEqual([
			'amc10',
			'amc12'
		]);
		expect(
			parse('answer=proof&answer=multiple-choice&answer=select:single').filters.answerTypes
		).toEqual(['multiple-choice', 'proof']);
	});

	it('swaps reversed ranges', () => {
		expect(parse('from=2020&to=2010').filters).toEqual({ yearFrom: 2010, yearTo: 2020 });
		expect(parse('dmin=7&dmax=2').filters).toEqual({ difficultyMin: 2, difficultyMax: 7 });
	});

	it('rounds difficulty to one decimal', () => {
		expect(parse('dmin=2.449').filters.difficultyMin).toBe(2.4);
	});

	it('keeps an open-ended range', () => {
		expect(parse('from=2015').filters).toEqual({ yearFrom: 2015 });
		expect(parse('dmax=3').filters).toEqual({ difficultyMax: 3 });
	});

	it('lowercases slugs and language tags', () => {
		expect(parse('competition=AMC10&lang=ZH-Hans').filters).toEqual({
			competitions: ['amc10'],
			language: 'zh-hans'
		});
	});

	it('treats the default sort as implicit', () => {
		expect(parse('sort=known').filters.sort).toBeUndefined();
		expect(parse('sort=newest').filters.sort).toBe('newest');
		expect(parse('competition=imo&sort=newest').filters.sort).toBeUndefined();
		expect(parse('q=x&sort=relevance').filters.sort).toBeUndefined();
		expect(parse('q=x&sort=newest').filters.sort).toBe('newest');
	});

	it('refuses "best match" when there is nothing to match', () => {
		expect(parse('sort=relevance').filters.sort).toBeUndefined();
	});
});

describe('defaultSort', () => {
	it('is relevance with a query, newest in a competition, and well-known contests first without', () => {
		expect(defaultSort({ q: 'x' })).toBe('relevance');
		expect(defaultSort({})).toBe('known');
		expect(defaultSort({ competitions: ['imo'] })).toBe('newest');
	});
});

describe('serializeSearch', () => {
	it('writes nothing for an empty state', () => {
		expect(serializeSearch({})).toBe('');
		expect(searchHref()).toBe('/search');
	});

	it('writes parameters in a fixed order', () => {
		expect(
			serializeSearch({
				cursor: 'CUR',
				filters: {
					sort: 'oldest',
					language: 'en',
					answerTypes: ['integer'],
					difficultyMax: 4,
					difficultyMin: 1.5,
					topics: ['geometry'],
					yearTo: 2010,
					yearFrom: 2005,
					competitions: ['aime', 'amc10'],
					q: 'triangle area'
				}
			})
		).toBe(
			'q=triangle+area&competition=aime&competition=amc10&from=2005&to=2010&topic=geometry' +
				'&dmin=1.5&dmax=4&answer=integer&lang=en&sort=oldest&cursor=CUR'
		);
	});

	it('omits the default sort', () => {
		expect(serializeSearch({ filters: { sort: 'known' } })).toBe('');
		expect(serializeSearch({ filters: { q: 'x', sort: 'relevance' } })).toBe('q=x');
	});

	it('round-trips: parse(serialize(parse(x))) equals parse(x)', () => {
		const queries = [
			'',
			'q=a+%26+b%3Dc',
			'competition=amc12,amc10&from=2020&to=2010&sort=easiest',
			'q=sqrt&topic=number-theory&dmin=3&answer=integer&lang=en&cursor=abc',
			'q=&sort=newest&junk=1'
		];
		for (const query of queries) {
			const once = parse(query);
			expect(parse(serializeSearch(once))).toEqual(once);
			// and the canonical form is a fixed point
			expect(serializeSearch(parse(serializeSearch(once)))).toBe(serializeSearch(once));
		}
	});

	it('builds links that drop the cursor when the filters change', () => {
		const state = parse('q=x&cursor=abc');
		expect(searchHref({ filters: { ...state.filters, yearFrom: 2000 } })).toBe(
			'/search?q=x&from=2000'
		);
	});
});

describe('activeFilterCount', () => {
	it('counts a range as one filter and ignores sort', () => {
		expect(activeFilterCount({})).toBe(0);
		expect(activeFilterCount(parse('from=2000&to=2010&sort=oldest').filters)).toBe(1);
		expect(activeFilterCount(parse('q=x&competition=aime&dmin=2&topic=algebra').filters)).toBe(4);
	});
});

describe('the chosen problem', () => {
	const choice = (query: string) => parseChoice(new URLSearchParams(query));

	it('is read from the address, and nothing that cannot be one', () => {
		expect(choice('q=circle')).toBeNull();
		expect(choice('problem=')).toBeNull();
		expect(choice('problem=../etc')).toBeNull();
		expect(choice('problem=AMC8-2010-1')).toEqual({ slug: 'amc8-2010-1' });
		expect(choice('problem=imo-1988-6&text=PT')).toEqual({ slug: 'imo-1988-6', language: 'pt' });
		expect(choice('problem=imo-1988-6&text=%22')).toEqual({ slug: 'imo-1988-6' });
	});

	it('stands at the end of the address, after the list it was chosen from', () => {
		const filters = { q: 'circle', language: 'en' };
		expect(
			serializeSearch({ filters, cursor: 'abc', choice: { slug: 'imo-1988-6', language: 'pt' } })
		).toBe('q=circle&lang=en&cursor=abc&problem=imo-1988-6&text=pt');
	});
});

it('asks for a language only when the text is not the usual one', () => {
	expect(languageToAsk({ isDefaultText: true, statementLanguage: 'en' })).toBeUndefined();
	expect(languageToAsk({ isDefaultText: false, statementLanguage: 'ru' })).toBe('ru');
	expect(problemHref('imo-1988-6')).toBe('/problem/imo-1988-6');
	expect(problemHref('imo-1988-6', 'ru')).toBe('/problem/imo-1988-6?lang=ru');
});
