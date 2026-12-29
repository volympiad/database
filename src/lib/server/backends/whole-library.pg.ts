/**
 * What people type, and what they have to find first, asked of the whole library. `VODB_LIBRARY` names its database on
 * the local server. Skipped where that is missing.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	localUrl,
	WHOLE_LIBRARY as LIBRARY,
	withLocal
} from '../../../../scripts/lib/local-postgres.ts';
import type { Page, ProblemFilters, ProblemSummary } from '../../vodb-model.ts';
import { createPostgresBackend, type PostgresBackend } from './postgres.ts';
import { didYouMean } from './spelling.ts';
import { seemsContest } from './unknown-contest.ts';

/** The test data has a dozen, a part of the library some thousands. */
const WHOLE = 100_000;

async function isThere(): Promise<boolean> {
	const [{ found }] = await withLocal(
		'postgres',
		(sql) => sql`select exists (select from pg_database where datname = ${LIBRARY}) as found`
	);
	if (!found) return false;
	return withLocal(LIBRARY, async (sql) => {
		const [{ can_search }] = await sql`
			select to_regprocedure('vodb.found_problems(jsonb)') is not null as can_search`;
		if (!can_search) return false;
		const [{ size }] = await sql`select count(*)::integer as size from vodb.problem_cards`;
		return size > WHOLE;
	});
}

/** Names, however they are written, with the slug of the problem. */
const NAMES: Record<string, string> = {
	'2018 AMC 10A 8': 'amc10-2018-a-8',
	'amc10a 2018 #8': 'amc10-2018-a-8',
	'AMC 10A 2018 Problem 8': 'amc10-2018-a-8',
	'AMC 12 #25 2019': 'amc12-2019-a-25',
	'2021 fall amc 10b 25': 'amc10-2021-fall-b-25',
	'AMC 12 2021 spring A 25': 'amc12-2021-a-25',
	'amc 8 2020 #25': 'amc8-2020-25',
	'2019 amc 10a answer key': 'amc10-2019-a-1',
	'aime 2014 i 7': 'aime-2014-i-7',
	'2014 AIME I Problem 7': 'aime-2014-i-7',
	'aime 2024 II-15': 'aime-2024-ii-15',
	'aime 2020 1': 'aime-2020-i-1',
	'AIME1 2012 14': 'aime-2012-i-14',
	'2012 AIME 2 #14': 'aime-2012-ii-14',
	'problem 5 USAMO 2003': 'usamo-2003-5',
	'usamo 2003 5': 'usamo-2003-5',
	'jmo 2015 3': 'usamo-2015-2',
	'imo88 6': 'imo-1988-6',
	'imo 1988 p6': 'imo-1988-6',
	'IMO 2019/3': 'imo-2019-3',
	'ISL 2010 G1': 'isl-2010-g1',
	'IMO Shortlist 2016 N5': 'isl-2016-n5',
	'imo 1988 number 6': 'imo-1988-6',
	'amc 12a 2020 q25': 'amc12-2020-a-25',
	'putnam b6 1985': 'putnam-1985-b6',
	'Putnam 1998 A6': 'putnam-1998-a6',
	'USATST 2014 2': 'usa-tst-2014-2',
	'BMO 2015 1': 'balkan-mo-2015-1',
	'bmo round 1 2015 3': 'gbr-bmo-2015-r1-3',
	'apmo 2019 5': 'apmo-2019-5',
	'hmmt february 2016 guts 36': 'hmmt-feb-2016-guts-36',
	'2015 amc 12b': 'amc12-2015-b-1',
	'IMO 2020': 'imo-2020-1',
	'poland 2003 2': 'pol-mo-2003-r3-2',
	'britain 2010 round 1 3': 'gbr-bmo-2010-r1-3',
	'usa 2003 5': 'usamo-2003-5',
	'vietnam 2007 3': 'vmo-2007-3',
	'spanish math olympiad 2005 2': 'ome-2005-final-2',
	'usamo 1': 'usamo-2026-1',
	'usamo 2019 day 2 problem 4': 'usamo-2019-4',
	'isl 2005 algebra 3': 'isl-2005-a3',
	'isl number theory 5 2010': 'imo-2010-3',
	'KöMaL 2016 B.4834': 'komal-2016-b.4834',
	'komal c1740': 'komal-2022-c.1740',
	'All-Russian 2007 11.8': 'rus-mo-2007-final-g11-11.8',
	'All-Russian 2007 grade 11 problem 8': 'rus-mo-2007-final-g11-11.8',
	'ARMO 2007 11.8': 'rus-mo-2007-final-g11-11.8',
	'CWMO 2015 3': 'chn-western-mo-2015-3'
};

/** Words, formulas and sentences. */
const TEXTS: Record<string, string> = {
	'\\frac{a^2+b^2}{ab+1}': 'imo-1988-6',
	'(a^2+b^2)/(ab+1)': 'imo-1988-6',
	'a^2+8bc': 'imo-2001-2',
	'1/a+1/b+1/c+1/(abc)=m/(a+b+c)': 'isl-2002-n4',
	'\\binom{2n}{n}': 'isl-2001-c6',
	'f(x^2+f(y))': 'apmo-2019-5',
	'find all functions f(x^2+f(y))': 'imo-1992-2',
	'isosceles triangle': 'tot-2021-spring-junior-o-4',
	'f(f(x))': 'putnam-2010-b5',
	'\\sin x + \\cos x': 'putnam-2003-a3',
	'\\lfloor x \\rfloor': 'aime-2009-i-6',
	'√2 irrational': 'hmmt-feb-2017-guts-33',
	'2^n-1 divisible by 7': 'imo-1964-1',
	// Putnam 1972 A5 has the formula as typed
	'2^n-1': 'putnam-1972-a5',
	'2^(n-1)': 'hmmt-feb-1998-calc-9',
	'n^2+1 divides': 'bmt-2021-disctb-1',
	// was: a problem with 3^n+1, for its text says "is an integer"
	'2^n+1 divisible by n^2': 'imo-1990-3',
	'3x3 magic square': 'irmo-1989-2',
	'rook 8 x 8 chessboard': 'tot-2002-fall-junior-a-5',
	windmill: 'imo-2011-2',
	'imo 2011 windmill': 'imo-2011-2',
	mississippi: 'amc10-2007-b-9',
	'nine-point circle': 'hmmt-feb-2016-guts-36',
	'euler line': 'isl-2016-g5',
	'sum of digits 4444^4444': 'imo-1975-4',
	'number of divisors of 2020': 'aime-2020-i-4',
	'regular hexagon side length 6': 'amc8-2007-12',
	'dodecahedron vertices': 'amc10-2023-a-18',
	'abc = 1': 'balticway-2006-12',
	'let ABC be a triangle with incenter I': 'imo-2006-1',
	'ants on a triangle': 't8dswpaa9h08'
};

/** Nothing has all of these words, or the paper no problem of this number. */
const CLOSEST: Record<string, string> = {
	'amc 8 2020 30': 'amc8-2020-1',
	'1000 lockers students toggle': 'aime-1996-9',
	// was: nothing
	'1000 lockers': 'aime-1996-9',
	'5555^2222+2222^5555 divisible by 7': 'ome-2008-local-4',
	'chessboard dominoes opposite corners removed': 'irmo-2021-4',
	'twelve coins one counterfeit three weighings': 'gillis-2020-1',
	'usamo 2019 day 2 problem 9': 'usamo-2019-1',
	// was: nothing, for "janitor" is in one text and weighed more than the other two together
	'isosceles trapezoid janitor': 'aime-2025-i-6'
};

/** Read as filters: what the first problem has to be, and how many there are where that is known. */
const READ: Record<string, { first: string; total?: number }> = {
	'isl 2016': { first: 'isl-2016-a1', total: 32 },
	'number theory 2019 imo shortlist': { first: 'imo-2019-4', total: 8 },
	'usamo 2020 inequality': { first: 'usamo-2020-6', total: 1 },
	'amc 10 2020': { first: 'amc10-2020-a-1', total: 50 },
	'imo 2019 day 1': { first: 'imo-2019-1', total: 6 },
	'putnam linear algebra': { first: 'putnam-2025-a4' },
	'hard combinatorics usamo': { first: 'usamo-2025-3' },
	bmo: { first: 'balkan-mo-2026-1' },
	// was: nothing, for no text of the paper says "answer key"
	'2019 amc 8 answer key': { first: 'amc8-2019-1' },
	'amc 8 2019 with answers': { first: 'amc8-2019-1' },
	'amc 8 2019 exam': { first: 'amc8-2019-1' },
	// was: no contest, and the Ibero-American one
	'american math competition 8 2015': { first: 'amc8-2015-1', total: 25 },
	'american math contest 8': { first: 'amc8-2026-1' },
	// a section of a shortlist, in its order
	'ISL 2023 G': { first: 'isl-2023-g1', total: 8 },
	'ISL 2023 N': { first: 'imo-2023-1', total: 8 },
	'isl 2023 a': { first: 'isl-2023-a1', total: 7 },
	'ISL G': { first: 'isl-2024-g1' },
	'Balkan shortlist 2012 G': { first: 'balkan-mo-2012-1', total: 8 },
	'CWMO 2015': { first: 'chn-western-mo-2015-1', total: 8 },
	// was: medians and averages first
	'AMC 8 probability': { first: 'amc8-2024-25' },
	'Hall marriage': { first: 'aime-2025-ii-11' },
	// was: Baltic Way 1990 Problem 17, with the word in its text
	beginner: { first: 'amc8-2026-1' },
	elementary: { first: 'amc8-2026-1' },
	'easy problems': { first: 'amc8-2026-1' }
};

/** No text may have the name, and the topic is offered. */
const THEOREMS: Record<string, string> = {
	Zsigmondy: 'number-theory/modular/orders-primitive-roots',
	'Combinatorial Nullstellensatz': 'combinatorics/advanced-methods',
	'Cauchy equation': 'algebra/functional-equations/real',
	'nesbitt inequality': 'algebra/inequalities/cauchy-schwarz',
	'butterfly theorem': 'geometry/projective',
	Morley: 'geometry/configurations/classical-points',
	'Erdős-Mordell inequality': 'geometry/inequalities',
	'Sylvester Gallai': 'combinatorics/combinatorial-geometry/points-lines'
};

const MEANT: Record<string, string> = {
	isoceles: 'isosceles',
	'isoceles triangel': 'isosceles triangle',
	paralelogram: 'parallelogram',
	'parralel lines': 'parallel lines',
	equalateral: 'equilateral',
	'cauchy schwartz': 'cauchy schwarz',
	pigenhole: 'pigeonhole',
	fibonaci: 'fibonacci',
	'putnum 1985': 'putnam 1985'
};
const WELL_SPELLED = ['snail', 'windmill', 'ceva', 'simson line', 'triangle', 'lucas'];

describe.skipIf(!(await isThere()))(`the library in ${LIBRARY}`, () => {
	let library: PostgresBackend;
	beforeAll(async () => {
		library = await createPostgresBackend({ url: localUrl(LIBRARY, 'site'), figureStore: '/' });
	});
	afterAll(() => library.close());

	const find = async (asked: ProblemFilters): Promise<Page<ProblemSummary>> =>
		library.searchProblems(await library.understand(asked), { limit: 5 });
	const firstOf = async (q: string) => (await find({ q })).items[0]?.slug;

	it.each(Object.entries(NAMES))('%s is %s', async (q, slug) => {
		expect(await firstOf(q)).toBe(slug);
	});
	it.each(Object.entries(TEXTS))('%s finds %s first', async (q, slug) => {
		expect(await firstOf(q)).toBe(slug);
	});
	// was: not among the first, for its text says "divides"
	it('a^2+b^2 divisible by ab+1 finds the famous one', async () => {
		const { items } = await find({ q: 'a^2+b^2 divisible by ab+1' });
		expect(items.slice(0, 2).map(({ slug }) => slug)).toContain('imo-1988-6');
	});
	// was: "Erdős" found 3 texts, and "Erdos" 3 others
	it.each([
		['Erdős', 'Erdos'],
		['Möbius', 'Mobius'],
		['número primo', 'numero primo']
	])('%s finds what %s finds, and more', async (typed, plain) => {
		const [all, some] = [await find({ q: typed }), await find({ q: plain })];
		expect(all.total).toBeGreaterThan(some.total!);
	});
	it.each(Object.entries(CLOSEST))('%s is closest to %s', async (q, slug) => {
		const { items, isClosest } = await find({ q });
		expect([items[0]?.slug, isClosest]).toEqual([slug, true]);
	});
	// was: two of the CEMC Pascal for the first, one of the Balkan shortlist for the second
	it.each(['Canadian Mathematical Olympiad 1995', 'Japan MO 2010'])(
		'%s is a contest we do not have',
		async (q) => {
			const { total, isClosest } = await find({ q });
			expect(isClosest || total === 0).toBe(true);
			expect(seemsContest(q)).toBe(true);
		}
	);
	it.each(Object.entries(READ))('%s are the problems %o', async (q, { first, total }) => {
		const found = await find({ q });
		expect(found.items[0]?.slug).toBe(first);
		if (total !== undefined) expect(found.total).toBe(total);
	});

	it('"imo 6" is the last problem of every IMO before those of its shortlists', async () => {
		const { items } = await find({ q: 'imo 6' });
		for (const { title } of items) expect(title).toMatch(/IMO \d{4} Problem 6$/);
	});
	// was: that of 2020 first, which is named after the Francophone olympiad of 2023
	it('"isl geometry 3" is the G3 of every shortlist, the newest first', async () => {
		const { items } = await find({ q: 'isl geometry 3' });
		expect(items.map(({ title }) => title)).toEqual(
			[2023, 2022, 2021, 2020, 2019].map((year) => `IMO Shortlist ${year} G3`)
		);
	});
	it('a contest in the filter gives its names and its numbers', async () => {
		const { items } = await find({ competitions: ['usajmo'], yearFrom: 2015, yearTo: 2015 });
		expect(items.map(({ title }) => title)).toEqual(
			[1, 2, 3, 4, 5].map((n) => expect.stringMatching(new RegExp(`Problem ${n}$`)))
		);
		for (const { title } of items) expect(title).toMatch(/USAJMO/);
	});

	const topicsNear = async (q: string) =>
		(await library.listOffers({ q })).flatMap((offer) =>
			offer.kind === 'topic' ? offer.slug : []
		);
	it.each(Object.entries(THEOREMS))('%s leads to %s', async (q, topic) => {
		expect(await topicsNear(q)).toEqual([topic]);
	});

	const countOf = async (q: string) => {
		const { total, isClosest } = await find({ q });
		return isClosest ? 0 : (total ?? 0);
	};
	const meantBy = async (q: string) =>
		(await didYouMean({ q }, await countOf(q), (typed) => library.correctSpelling(typed), countOf))
			?.q ?? null;
	it.each(Object.entries(MEANT))('%s means %s', async (q, meant) => {
		expect(await meantBy(q)).toBe(meant);
	});
	it.each(WELL_SPELLED)('%s means what it says', async (q) => {
		expect(await meantBy(q)).toBeNull();
	});
});
