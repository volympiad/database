import { describe, expect, it } from 'vitest';
import type { ContestSummary } from '#lib/vodb-model.ts';
import { decadesOf, groupsOf, isCompact, yearsOf, type Year } from './years.ts';

const contest = (year: number | null, paper: string | null, isPaper = true) =>
	({
		slug: `${year}-${paper}`,
		name: `C ${paper ?? year}`,
		year,
		paper,
		isPaper
	}) as ContestSummary;
const edition = (year: number | null, ...papers: (string | null)[]) => ({
	year,
	contests: papers.map((paper) => contest(year, paper))
});
type Edition = ReturnType<typeof edition>;
/** Each year with whether it is a link itself, and the names below it. */
const read = (...editions: Edition[]) =>
	yearsOf({ editions }).map(({ title, own, papers }) => [
		title,
		own !== null,
		papers.map(({ name }) => name)
	]);

describe('yearsOf', () => {
	it('names a paper by what tells it from the others of its year', () => {
		expect(read(edition(2019, 'I', 'II'), edition(2018, null))).toEqual([
			['2019', false, ['I', 'II']],
			['2018', true, []]
		]);
		expect(read(edition(null, 'Round 1'))).toEqual([['', false, ['Round 1']]]);
		expect(read(edition(null, null))).toEqual([['', false, ['C null']]]);
	});

	// was: "Putnam 1958" and "Fall" side by side, in a list of 85 years that all said "Putnam"
	it('has the paper without a name of its own at the year, beside others as well', () => {
		expect(read(edition(1958, null, 'Fall'))).toEqual([['1958', true, ['Fall']]]);
	});

	it('leaves out a name that every paper alone in its year has', () => {
		expect(read(edition(2019, 'Final'), edition(2018, 'Final'))).toEqual([
			['2019', true, []],
			['2018', true, []]
		]);
		// beside another paper it says which one it is
		expect(read(edition(2019, 'Heats', 'Final'), edition(2018, 'Final'))).toEqual([
			['2019', false, ['Heats', 'Final']],
			['2018', true, []]
		]);
		// and so it does where another year has another one
		expect(read(edition(2019, 'Heats'), edition(2018, 'Final'))).toEqual([
			['2019', false, ['Heats']],
			['2018', false, ['Final']]
		]);
	});

	// was: "2027" above a contest that everybody calls 2026/27
	it('goes by seasons where the papers do', () => {
		expect(read(edition(2027, '2026/27 Round 1', '2026/27 Round 2'))).toEqual([
			['2026/27', false, ['Round 1', 'Round 2']]
		]);
		expect(read(edition(2027, '2026/27'))).toEqual([['2026/27', true, []]]);
	});

	it('sets apart what is of none of the papers of its year', () => {
		const stray = contest(2025, null, false);
		const editions = [{ year: 2025, contests: [contest(2025, 'I'), contest(2025, 'II'), stray] }];
		const [year] = yearsOf({ editions });
		expect(year.papers.map(({ name }) => name)).toEqual(['I', 'II']);
		expect(year.others).toEqual([stray]);
	});
});

// was: "District stage Grade 6", "District stage Grade 7" and so on, 20,000 pixels of it on a phone
describe('groupsOf', () => {
	const grouped = (...names: string[]) =>
		groupsOf(names.map((name) => ({ contest: contest(2021, name), name }))).map(
			({ label, papers }) => [label, ...papers.map(({ name }) => name)]
		);
	const each = (label: string, ...names: string[]) => names.map((name) => `${label} ${name}`);

	it('says once what the names of several papers begin with', () => {
		expect(
			grouped(
				...each('District stage Grade', '6', '7', '8', '9'),
				...each('Final stage Grade', '8', '9', '10', '11'),
				'Team Round'
			)
		).toEqual([
			['District stage Grade', '6', '7', '8', '9'],
			['Final stage Grade', '8', '9', '10', '11'],
			['', 'Team Round']
		]);
	});

	it('prefers what saves the most words', () => {
		const primary = each('School round Primary Grade', '4', '5', '6', '7');
		const secondary = each('School round Secondary Year', '1', '2', '3', '4');
		expect(grouped(...primary, ...secondary).map(([label]) => label)).toEqual([
			'School round Primary Grade',
			'School round Secondary Year'
		]);
		expect(grouped(...each('Fall', 'Junior A', 'Junior O', 'Senior A', 'Senior O'))).toEqual([
			['Fall', 'Junior A', 'Junior O', 'Senior A', 'Senior O']
		]);
	});

	it('leaves few papers, and those with nothing in common, as they are', () => {
		expect(grouped('Round 1', 'Round 2', 'Round 3')).toEqual([
			['', 'Round 1'],
			['', 'Round 2'],
			['', 'Round 3']
		]);
		expect(grouped('Algebra', 'Calculus', 'Geometry', 'Team')).toHaveLength(4);
		// one that is all of what the others begin with keeps its name
		expect(grouped('Final', 'Final A', 'Final B', 'Final C')).toHaveLength(4);
		expect(grouped()).toEqual([]);
	});
});

it('fits years into a grid where a cell has room for the names of their papers', () => {
	const fits = (...editions: Edition[]) => isCompact(yearsOf({ editions }));
	expect(fits(edition(2021, 'A', 'B', 'Fall A', 'Fall B'), edition(2001, null))).toBe(true);
	expect(fits(edition(2021, 'Grade 9 Day 1', 'Grade 9 Day 2'))).toBe(false);
	expect(fits(edition(2021, 'Round 1', 'Round 2', 'Round 3', 'Round 4'))).toBe(false);
	expect(fits(edition(null, 'A', 'B'))).toBe(false);
	// was: "Categ", and "ory I" below it
	expect(fits(edition(2021, 'Junior', 'Senior'))).toBe(true);
	expect(fits(edition(2021, 'Category I', 'Category II'))).toBe(false);
});

describe('decadesOf', () => {
	const years = (...of: number[]) => yearsOf({ editions: of.map((year) => edition(year, null)) });
	const titles = (half: (Year | null)[]) => half.map((year) => year?.title ?? '');

	it('has every year below the one ten years later, and gaps where there was none', () => {
		const decades = decadesOf(years(2021, 2020, 2019, 2018, 2017, 2016, 2014, 2012, 2011, 2010))!;
		expect(decades.map((halves) => halves.map(titles))).toEqual([
			[
				['2020', '2021', '', '', ''],
				['', '', '', '', '']
			],
			[
				['2010', '2011', '2012', '', '2014'],
				['', '2016', '2017', '2018', '2019']
			]
		]);
	});

	it('is not for a handful of years', () => {
		expect(decadesOf(years(2021, 2020, 2011))).toBeNull();
	});
});
