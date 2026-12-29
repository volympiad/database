import { describe, expect, it } from 'vitest';
import type { ContestSummary } from '../../vodb-model.ts';
import {
	chronological,
	editionsOf,
	neighbours,
	normaliseSlug,
	sameYear,
	sortGroups,
	tellPapers,
	titleFrom,
	yearsAround
} from './browse-order.ts';

const paper = (slug: string, year: number | null, label: string | null = null) =>
	({ slug, name: slug, year, paper: label, isPaper: true }) as ContestSummary;
const slugs = (papers: { slug: string }[]) => papers.map((entry) => entry.slug);

it('normalises a slug as lookups key it', () => {
	expect(normaliseSlug(' /AMC10-2018-A/ ')).toBe('amc10-2018-a');
});

describe('the title of a problem without a number', () => {
	// was: every problem of a match had the name of the year alone
	it('has the mark of the source where that names the problem', () => {
		const titled = [
			['FCML 2026/27', 'Match 1 Right Triangles 5-3'],
			['France TST 2012', 'test janvier, exercice 4'],
			['Kyiv MO 2010', 'Juniors, Problem 4']
		];
		for (const [place, mark] of titled) expect(titleFrom(place, mark)).toBe(`${place}, ${mark}`);
	});

	it('has the place alone where the mark says less, or the same again', () => {
		const silent = [
			// a number that may be another one than that of the paper
			['LMT 2019', 'p18'],
			['LMT 2019', '4.'],
			['Romania TST', 'Problema 4'],
			// a group of problems, or the paper
			['PEN', 'PEN A Problems'],
			['Tournament of Towns', '2012 Tournament of Towns'],
			['Cabri Clubs', '13th Cabri Clubs 2 p9'],
			// not in our letters
			['IFYM Sozopol 2016', 'Финал, 10-12 клас, 7']
		];
		for (const [place, mark] of silent) {
			expect(titleFrom(place, mark), mark).toBe(place);
		}
		expect(titleFrom('PEN', null)).toBe('PEN');
	});
});

describe('the papers of a competition', () => {
	const papers = [
		paper('b18', 2018, 'B'),
		paper('undated', null),
		paper('a18', 2018, 'A'),
		paper('ii', 2017, '10'),
		paper('i', 2017, '9')
	];

	it('are in sitting order, labels compared as numbers, undated ones first', () => {
		expect(slugs(chronological(papers))).toEqual(['undated', 'i', 'ii', 'a18', 'b18']);
	});

	it('are grouped by edition, newest first, undated last', () => {
		expect(editionsOf(papers).map((edition) => [edition.year, ...slugs(edition.contests)])).toEqual(
			[
				[2018, 'a18', 'b18'],
				[2017, 'i', 'ii'],
				[null, 'undated']
			]
		);
	});

	it('know their neighbours', () => {
		expect(neighbours(papers, 'a18')).toEqual({
			previous: { slug: 'ii', name: 'ii', year: 2017, paper: '10' },
			next: { slug: 'b18', name: 'b18', year: 2018, paper: 'B' }
		});
		expect(neighbours(papers, 'b18').next).toBeNull();
		expect(slugs(sameYear(papers, 'a18'))).toEqual(['b18']);
	});

	// was: "2025 AIME" with one problem stood before the AIME I of that year, as if it were a third paper
	it('are told from the problems of a year that are of none of them', () => {
		const held = (slug: string, year: number, label: string | null, hasNumbers: boolean) =>
			({ slug, name: slug, year, paper: label, hasNumbers }) as Omit<ContestSummary, 'isPaper'> & {
				hasNumbers: boolean;
			};
		const told = tellPapers([
			held('stray', 2025, null, false),
			held('ii', 2025, 'II', true),
			held('i', 2025, 'I', true),
			held('season-stray', 2024, '2023/24', false),
			held('final', 2024, '2023/24 Final', false),
			// all there is of its year
			held('alone', 2023, null, false),
			held('only', 2022, null, true)
		]);
		expect(slugs(told.filter(({ isPaper }) => !isPaper))).toEqual(['stray', 'season-stray']);
		expect(told[0]).not.toHaveProperty('hasNumbers');
		expect(editionsOf(told).map((edition) => slugs(edition.contests))).toEqual([
			['i', 'ii', 'stray'],
			['final', 'season-stray'],
			['alone'],
			['only']
		]);
		expect(neighbours(told, 'i').previous?.slug).toBe('final');
		expect(neighbours(told, 'stray')).toEqual({ previous: null, next: null });
		expect(slugs(sameYear(told, 'stray'))).toEqual(['i', 'ii']);
		expect(slugs(sameYear(told, 'i'))).toEqual(['ii']);
		expect(sameYear(told, 'alone')).toEqual([]);
		expect(yearsAround(told, 'stray')).toEqual({ yearBefore: null, yearAfter: null });
	});

	// was: "amc 10 2021 fall" led to three problems as to a whole paper, and not to Fall A and Fall B
	it('are told from the problems of a sitting that had several', () => {
		const held = (slug: string, label: string, hasNumbers: boolean) => ({
			slug,
			year: 2021,
			paper: label,
			hasNumbers
		});
		const told = tellPapers([
			held('fall', 'Fall', false),
			held('fall-a', 'Fall A', true),
			held('spring', 'Spring', false),
			held('springboard-a', 'Springboard A', true),
			held('winter', 'Winter', true),
			held('winter-a', 'Winter A', true)
		]);
		expect(slugs(told.filter(({ isPaper }) => !isPaper))).toEqual(['fall']);
	});

	it('know the same paper of the years around', () => {
		const around = (slug: string, ...all: ContestSummary[]) => {
			const { yearBefore, yearAfter } = yearsAround(all, slug);
			return [yearBefore?.slug ?? null, yearAfter?.slug ?? null];
		};
		const aime = [2018, 2019, 2021].flatMap((year) => [
			paper(`${year}-i`, year, 'I'),
			paper(`${year}-ii`, year, 'II')
		]);
		expect(around('2019-ii', ...aime)).toEqual(['2018-ii', '2021-ii']);
		expect(around('2018-i', ...aime)).toEqual([null, '2019-i']);
		const seasons = [
			paper('first', 2024, '2023/24 Final'),
			paper('other', 2025, '2024/25 Semifinal'),
			paper('second', 2025, '2024/25 Final'),
			paper('undated', null, 'Final')
		];
		expect(around('second', ...seasons)).toEqual(['first', null]);
		expect(around('undated', ...seasons)).toEqual([null, null]);
		expect(around('s24', paper('s23', 2023, '2022/23'), paper('s24', 2024, '2023/24'))).toEqual([
			's23',
			null
		]);
	});
});

it('sorts groups by organisation, those without one last, and leaves its input alone', () => {
	const group = (name: string | null, country: string | null, ...competitions: string[]) =>
		({
			organisation: name === null ? null : { name },
			country,
			competitions: competitions.map((shortName) => ({ shortName }))
		}) as Parameters<typeof sortGroups>[0][number];
	const groups = [group(null, 'US'), group(null, 'DE'), group('MAA', 'US', 'AMC 10', 'AMC 8')];
	const sorted = sortGroups(groups);
	expect(sorted.map((entry) => entry.organisation?.name ?? entry.country)).toEqual([
		'MAA',
		'DE',
		'US'
	]);
	expect(sorted[0].competitions.map((entry) => entry.shortName)).toEqual(['AMC 8', 'AMC 10']);
	expect(groups[2].competitions[0].shortName).toBe('AMC 10');
});
