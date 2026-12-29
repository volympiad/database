/**
 * The contract of `VodbBackend`, written as the tests every backend has to pass.
 *
 * A backend's spec calls `describeVodbBackend` with a function that builds the backend over a
 * given set of rows. The rows are the small database of `fixture.testdata.ts`, in the table
 * format of the fixture file: a backend with its own storage loads them into it first.
 *
 * Nothing in here may know how a backend works. What is specific to one (the encoding of its
 * cursors, the URLs of its figures) is tested in that backend's own spec.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { ANSWER_KINDS } from '../../catalogue/answer-types.ts';
import type { Licence, Page, ProblemFilters, ProblemSummary } from '../../vodb-model.ts';
import type { VodbBackend } from '../vodb.ts';
import type { FixtureData, FixtureProblem } from './fixture-format.ts';
import {
	idOf,
	LAYERED_LICENCES,
	nameOf,
	partlyPlacedData,
	SECRET,
	testData
} from './fixture.testdata.ts';

/** The problems of a list, by the names the test data gives them. */
const ids = (items: ProblemSummary[]) => items.map((item) => nameOf(item.id));

/** 12 visible problems, all of well-known contests: p1-p5 and seven fillers. p6 is hidden. */
const NEWEST = ['p5', 'p4', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'p1', 'p2', 'p3'];
/** In the order `known`, the one of a list without filters: the text of p4 may not be shown. */
const KNOWN = [...NEWEST.filter((name) => name !== 'p4'), 'p4'];

export function describeVodbBackend(make: (data: FixtureData) => Promise<VodbBackend>): void {
	let db: VodbBackend;
	beforeAll(async () => {
		db = await make(testData());
	});

	const search = async (filters: ProblemFilters, limit = 50) =>
		db.searchProblems(filters, { limit });

	/** The test data with other texts for some of its problems; the first is the original. */
	const withTexts = (texts: Record<string, [language: string, source: string][]>) => {
		const data = testData();
		for (const [name, statements] of Object.entries(texts)) {
			const problem = data.problems.find(({ id }) => id === idOf(name))!;
			problem.statements = statements.map(([language, source]) => ({
				language,
				source,
				html: `<p>${language}</p>`
			}));
		}
		return data;
	};

	describe('searchProblems: order', () => {
		it('begins with the contests people know, then lists newest first', async () => {
			expect(ids((await search({})).items)).toEqual(KNOWN);
			const data = testData();
			// the newest paper, of a contest few have heard of
			data.competitions[2] = { ...data.competitions[2], slug: 'local-mo' };
			data.contests[3] = { ...data.contests[3], slug: 'local-mo-2020' };
			const local = await make(data);
			const [newest, ...others] = KNOWN;
			const unread = others.pop();
			expect(ids((await local.searchProblems({})).items)).toEqual([...others, newest, unread]);
			expect(ids((await local.searchProblems({ sort: 'newest' })).items)).toEqual(NEWEST);
			// who has chosen contests is not shown one before the other
			const chosen = { competitions: ['local-mo', 'amc10', 'amc12'] };
			expect(ids((await local.searchProblems(chosen)).items)).toEqual(NEWEST);
		});

		it('names a problem in it after the contest people know', async () => {
			const data = testData();
			const place = data.appearances.find(({ problemId }) => problemId === idOf('p1'))!;
			data.competitions.push({
				...data.competitions[2],
				id: 'c-local',
				slug: 'local-mo',
				shortName: 'Local'
			});
			data.contests.push({
				...data.contests[3],
				id: 't-local',
				slug: 'local-mo-2010',
				competitionId: 'c-local',
				year: 2010,
				name: 'Local 2010',
				editionTitle: 'Local 2010'
			});
			place.primary = false;
			data.appearances.push({
				...place,
				competitionId: 'c-local',
				contestId: 't-local',
				label: '9',
				ordinal: 9,
				primary: true,
				sourceUrl: null
			});
			const db = await make(data);
			const titleIn = async (filters: ProblemFilters) =>
				(await db.searchProblems(filters)).items.find(({ id }) => id === idOf('p1'))?.title;
			expect(await titleIn({})).toBe('2018 AMC 10A Problem 1');
			expect(await titleIn({ sort: 'newest' })).toBe('Local 2010 Problem 9');
			expect(await titleIn({ competitions: ['local-mo'] })).toBe('Local 2010 Problem 9');
			expect(ids((await db.searchProblems({})).items)).toEqual(KNOWN);
		});

		// was: a list began with texts that most visitors cannot read
		it('ends with what cannot be read here in the language of the site', async () => {
			const db = await make(
				withTexts({ p5: [['fr', 'Montrer que tout tournoi a un vainqueur.']] })
			);
			expect(ids((await db.searchProblems({})).items)).toEqual([...KNOWN.slice(1, -1), 'p5', 'p4']);
			expect(ids((await db.searchProblems({ sort: 'newest' })).items)).toEqual(NEWEST);
		});

		it('lists newest first: year, competition, paper, number', async () => {
			const page = await search({ sort: 'newest' });
			expect(ids(page.items)).toEqual(NEWEST);
			expect(page.total).toBe(12);
			expect(page.nextCursor).toBeNull();
			expect(page.prevCursor).toBeNull();
		});

		it('never returns a hidden problem', async () => {
			expect(ids((await search({})).items)).not.toContain('p6');
			expect(ids((await search({ q: 'hidden' })).items)).toEqual([]);
		});

		it('sorts oldest first', async () => {
			expect(ids((await search({ sort: 'oldest' })).items).slice(0, 4)).toEqual([
				'p1',
				'p2',
				'p3',
				'p4'
			]);
		});

		it('sorts by difficulty with unrated problems last', async () => {
			const easiest = ids((await search({ sort: 'easiest' })).items);
			expect(easiest.slice(0, 3)).toEqual(['p1', 'p2', 'f2']);
			expect(easiest.at(-1)).toBe('p4');
			const hardest = ids((await search({ sort: 'hardest' })).items);
			expect(hardest.slice(0, 2)).toEqual(['p5', 'p3']);
			expect(hardest.at(-1)).toBe('p4');
		});

		it('puts an undated edition last in both directions of time, and in no range of years', async () => {
			const data = testData();
			data.contests[3] = { ...data.contests[3], year: null, paper: 'Round 1', name: 'IMO Round 1' };
			const undated = await make(data);
			for (const sort of ['newest', 'oldest'] as const) {
				expect(ids((await undated.searchProblems({ sort })).items).at(-1), sort).toBe('p5');
			}
			expect((await undated.searchProblems({ yearFrom: 1800 })).total).toBe(11);
			expect((await undated.searchProblems({ yearTo: 2100 })).total).toBe(11);
			const competition = (await undated.getCompetition('imo'))!;
			expect(competition).toMatchObject({ firstYear: null, lastYear: null });
			expect(competition.editions).toMatchObject([
				{ year: null, contests: [{ paper: 'Round 1' }] }
			]);
		});

		// was: the list of the newest problems began with contests of a season that ends next year
		it('ends with what is dated after this year, but not within a chosen contest', async () => {
			const data = testData();
			data.contests[3] = { ...data.contests[3], slug: 'imo-2099', year: 2099, name: 'IMO 2099' };
			const ahead = await make(data);
			const [ofLater, ...others] = NEWEST;
			expect(ids((await ahead.searchProblems({ sort: 'newest' })).items)).toEqual([
				...others,
				ofLater
			]);
			expect(ids((await ahead.searchProblems({ sort: 'known' })).items)).toEqual([
				...KNOWN.slice(1, -1),
				ofLater,
				'p4'
			]);
			const chosen = { competitions: ['imo', 'amc10', 'amc12'] };
			expect(ids((await ahead.searchProblems(chosen)).items)).toEqual(NEWEST);
			expect(ids((await ahead.searchProblems({ yearFrom: 2099 })).items)).toEqual([ofLater]);

			// and the pages of the list run on over the place where it is turned, both ways
			for (const limit of [1, 5, 11]) {
				const seen = ({ cursor, start, items }: Page<ProblemSummary>) => ({
					cursor,
					start,
					items: ids(items)
				});
				const pages: ReturnType<typeof seen>[] = [];
				let page = await ahead.searchProblems({ sort: 'newest' }, { limit });
				for (;;) {
					pages.push(seen(page));
					if (!page.nextCursor) break;
					const { nextCursor: cursor } = page;
					page = await ahead.searchProblems({ sort: 'newest' }, { cursor, limit });
				}
				expect(pages.flatMap(({ items }) => items)).toEqual([...others, ofLater]);
				expect(pages.map(({ start }) => start)).toEqual(pages.map((_, index) => index * limit));
				for (const expected of pages.slice(0, -1).reverse()) {
					const { prevCursor: cursor } = page;
					page = await ahead.searchProblems({ sort: 'newest' }, { cursor, limit });
					expect(seen(page)).toEqual(expected);
				}
				expect(page.prevCursor).toBeNull();
			}
		});

		it('ranks by the statement; a word of a title only finds the problem', async () => {
			// "2018" is in the titles of p1-p3 and in the statement of p3
			const page = await search({ q: '2018' });
			expect(ids(page.items)).toEqual(['p3', 'p1', 'p2']);
		});

		// was: "circle tangent" began with every problem of the Berkeley Math Circle
		it('does not take the name of a contest for what its problems are about', async () => {
			const data = withTexts({
				p1: [['en', 'A line is tangent to a parabola.']],
				p3: [['en', 'A circle is tangent to a line, another circle is tangent to it.']]
			});
			data.competitions[0].shortName = 'Math Circle';
			data.contests[0].name = 'Math Circle 2018 A';
			const { items } = await (await make(data)).searchProblems({ q: 'circle tangent' });
			expect(ids(items)).toEqual(['p3', 'p1']);
		});

		// was: "circle" began with them, and "Golden Number Tournament" answered "number"
		it('puts the problems of a contest with such a word in its name after those with it', async () => {
			const data = withTexts({
				p1: [['en', 'A line is tangent to a parabola.']],
				p3: [['en', 'A circle is tangent to a line.']]
			});
			data.topics.push({ slug: 'geometry/circles', name: 'Circles', parent: 'geometry' });
			data.competitions[0].shortName = 'Berkeley Math Circle';
			const found = ids((await (await make(data)).searchProblems({ q: 'circle' })).items);
			expect(found[0]).toBe('p3');
			expect(found).toContain('p1');
		});
	});

	describe('searchProblems: what comes first', () => {
		const texts = {
			p1: 'Prove that $\\frac{a^{2}+b^{2}}{ab+1}$ is a square.',
			p3: 'Prove that $a^2$, $b^2$ and $ab+1$ are squares.'
		};
		/** The problems a query finds where p1 and p3 have these texts, in order. */
		const found = async (q: string, { p1, p3 }: { p1: string; p3: string } = texts) => {
			const db = await make(withTexts({ p1: [['en', p1]], p3: [['en', p3]] }));
			return ids((await db.searchProblems({ q })).items);
		};

		// was: "(a^2+b^2)/(ab+1)" began with problems that have an "a", a "2" and a "1"
		it('is a problem with the formula as it was typed, however it is written', async () => {
			for (const q of [
				'(a^2+b^2)/(ab+1)',
				'\\frac{a^2+b^2}{ab+1}',
				'square $\\dfrac{a^2+b^2}{ab+1}$'
			]) {
				expect((await found(q))[0], q).toBe('p1');
				const { p1, p3 } = texts;
				expect((await found(q, { p1: p3, p3: p1 }))[0], q).toBe('p3');
			}
		});

		// was: "2^n+1 divisible by n^2" began with 3^n+1, for the IMO of 1990 does not say "divisible"
		it('is a problem with the formula, whether it has the words beside it or not', async () => {
			const p1 = 'Find all $n$ for which $\\frac{2^n+1}{n^2}$ is an integer.';
			const p3 = 'Is $3^n+1$ divisible by $n^2$, or by 2?';
			expect(await found('2^n+1 divisible by n^2', { p1, p3 })).toEqual(['p1', 'p3']);
			expect(await found('2^n+1 divisible by n^2', { p1: p3, p3: p1 })).toEqual(['p3', 'p1']);
		});

		it('is a problem with the words one after the other', async () => {
			const p1 = 'A table is round. A square is on the table.';
			const p3 = 'A round table is here.';
			expect(await found('round table', { p1, p3 })).toEqual(['p3', 'p1']);
			expect(await found('round table', { p1: p3, p3: p1 })).toEqual(['p1', 'p3']);
		});

		// was: "ants" began with the antiparallel lines of a contest people know
		it('is a problem with the whole word before one with a longer word', async () => {
			const whole = 'An ant is here.';
			const longer = 'The antelope is here.';
			expect(await found('ant', { p1: whole, p3: longer })).toEqual(['p1', 'p3']);
			expect(await found('ant', { p1: longer, p3: whole })).toEqual(['p3', 'p1']);
		});

		// was: "n^2+1" found n^2+100, and "2^n-1" was the same as 2^{n-1}
		it('is a problem with that formula and not with one that begins or ends like it', async () => {
			const pairs = [
				['n^2+1', 'Let $n^2 + 1$ be prime.', 'Let $n^2 + 100$ and $1$ be here.'],
				['2^n-1', 'Let $2^n - 1$ be prime.', 'Let $2^{n-1}$ be here.'],
				['2^(n-1)', 'Let $2^{n-1}$ be prime.', 'Let $2^n - 1$ be here.'],
				['3x3', 'A $3 \\times 3$ square.', 'There are 3 squares and 13 x 37 more.']
			];
			for (const [q, right, wrong] of pairs) {
				expect((await found(q, { p1: right, p3: wrong }))[0], q).toBe('p1');
				expect((await found(q, { p1: wrong, p3: right }))[0], q).toBe('p3');
			}
		});

		it('is among equals one of a well-known contest, then one with a difficulty', async () => {
			const names = ['p1', 'p3', 'f2'];
			const data = withTexts(Object.fromEntries(names.map((name) => [name, [['en', 'A zebra.']]])));
			const problemOf = (name: string) => data.problems.find(({ id }) => id === idOf(name))!;
			problemOf('f2').difficulty = null;
			// p1 is of the AMC 10 alone, p3 of the AMC 12
			data.competitions[1] = { ...data.competitions[1], slug: 'local-mo' };
			const { items } = await (await make(data)).searchProblems({ q: 'zebra' });
			expect(ids(items)).toEqual(['p1', 'f2', 'p3']);
		});
	});

	describe('searchProblems: the closest, where nothing has every word', () => {
		const q = 'lockers students opened marbles';
		const about = {
			p1: 'A hundred students opened a hundred lockers.',
			p3: 'Some students are in a school.',
			p5: 'The marbles are red.'
		};
		const near = () =>
			make(
				withTexts(Object.fromEntries(Object.entries(about).map(([p, text]) => [p, [['en', text]]])))
			);

		// was: nothing
		it('are the problems with most of the words, and are called so', async () => {
			const db = await near();
			const page = await db.searchProblems({ q });
			expect(ids(page.items)).toEqual(['p1']);
			expect(page).toMatchObject({ total: 1, isClosest: true });
		});

		// was: nothing, for "1000 lockers"
		it('are of two words those with the one that is there', async () => {
			const db = await near();
			const page = await db.searchProblems({ q: 'lockers zebra' });
			expect(ids(page.items)).toEqual(['p1']);
			expect(page).toMatchObject({ total: 1, isClosest: true });
		});

		it('are none for one word or where none is anywhere, and where a problem has all of them', async () => {
			const db = await near();
			for (const q of ['zebra', 'zebra giraffe']) {
				expect(await db.searchProblems({ q }), q).toMatchObject({ total: 0, isClosest: false });
			}
			expect(await db.searchProblems({ q: 'hundred students lockers' })).toMatchObject({
				total: 1,
				isClosest: false
			});
		});

		// was: "canada 1995 3" found what has a 1995 and a 3
		it('have more in common with the query than numbers', async () => {
			const db = await make(withTexts({ p1: [['en', 'Find 3 divisors of 1995.']] }));
			expect(await db.searchProblems({ q: 'zebra 1995 3' })).toMatchObject({
				total: 0,
				isClosest: false
			});
			expect(ids((await db.searchProblems({ q: 'zebra divisors 1995' })).items)).toEqual(['p1']);
		});

		it('keep the filters', async () => {
			const db = await near();
			expect(await db.searchProblems({ q, competitions: ['amc12'] })).toMatchObject({
				total: 0,
				isClosest: false
			});
		});
	});

	// was: by the primary place of each problem, so that the AMC 10 of a year began with what it shares
	// with the AMC 12, and an old problem in a new paper stood among the old ones
	describe('searchProblems: the order within a contest', () => {
		/**
		 * Of the AMC 10: 2018 A with p1, p2 and, as its number 10, p3; 2018 B with f2 and f3; 2018 with
		 * f4, which is of neither. And p1 again in a paper of the AMC 12 eight years later.
		 */
		const withPapers = () => {
			const data = testData();
			const contest = (id: string, competition: string, year: number, paper: string | null) => {
				const end = paper ? `-${paper.toLowerCase()}` : '';
				data.contests.push({
					id,
					slug: `amc${competition}-${year}${end}`,
					competitionId: `c-${competition}`,
					year,
					paper,
					name: `${year} AMC ${competition}${paper ?? ''}`,
					editionTitle: `${year} AMC ${competition}`,
					date: null
				});
			};
			contest('t-10-18b', '10', 2018, 'B');
			contest('t-10-18', '10', 2018, null);
			contest('t-12-26a', '12', 2026, 'A');
			const placeOf = (name: string) =>
				data.appearances.find(({ problemId }) => problemId === idOf(name))!;
			Object.assign(placeOf('f2'), { contestId: 't-10-18b', label: '1', ordinal: 1 });
			Object.assign(placeOf('f3'), { contestId: 't-10-18b', label: '2', ordinal: 2 });
			Object.assign(placeOf('f4'), { contestId: 't-10-18', label: null, ordinal: null });
			const again = { primary: false, sourceUrl: null };
			data.appearances.push(
				{ ...placeOf('p3'), ...again, competitionId: 'c-10', contestId: 't-10-18a', label: '10' },
				{ ...placeOf('p1'), ...again, competitionId: 'c-12', contestId: 't-12-26a', label: '1' }
			);
			data.appearances.find(
				({ problemId, contestId }) => problemId === idOf('p3') && contestId === 't-10-18a'
			)!.ordinal = 10;
			return data;
		};
		let papers: VodbBackend;
		beforeAll(async () => {
			papers = await make(withPapers());
		});
		const titles = async (filters: ProblemFilters) =>
			(await papers.searchProblems(filters, { limit: 50 })).items.map(({ title }) => title);

		it('is that of its papers: A before B, number for number, then what is of no paper', async () => {
			const of2018 = { competitions: ['amc10'], yearFrom: 2018, yearTo: 2018 };
			expect(await titles(of2018)).toEqual([
				'2018 AMC 10A Problem 1',
				'2018 AMC 10A Problem 2',
				'2018 AMC 10A Problem 10',
				'2018 AMC 10B Problem 1',
				'2018 AMC 10B Problem 2',
				'2018 AMC 10'
			]);
			expect(await titles({ ...of2018, sort: 'oldest' })).toEqual(await titles(of2018));
		});

		it('goes by the year of the paper in that contest, not of another one', async () => {
			expect(await titles({ competitions: ['amc12'] })).toEqual([
				'2026 AMC 12A Problem 1',
				'2018 AMC 12A Problem 1',
				'2018 AMC 12A Problem 2'
			]);
			expect((await titles({ competitions: ['amc12'], sort: 'oldest' })).at(-1)).toBe(
				'2026 AMC 12A Problem 1'
			);
			// the problem stands where it was first set in a list of everything
			expect((await titles({ sort: 'newest' }))[0]).toBe('IMO 2020 Problem 1');
		});

		// was: "isl geometry 3" began with that of 2020, which is named after a contest of 2023
		it('is the same for a contest that is named in the query', async () => {
			expect(await titles({ q: 'amc 12' })).toEqual(await titles({ competitions: ['amc12'] }));
			expect(await titles({ q: 'amc 12 1' })).toEqual([
				'2026 AMC 12A Problem 1',
				'2018 AMC 12A Problem 1'
			]);
		});

		// was: a problem of the AMC 10 that the AMC 12 set again in 2026 was one of the AMC 10 of 2026
		it('takes the year from the paper in that contest', async () => {
			const of2026 = { yearFrom: 2026, yearTo: 2026 };
			expect(await titles({ ...of2026, competitions: ['amc10'] })).toEqual([]);
			expect(await titles({ ...of2026, competitions: ['amc12'] })).toEqual([
				'2026 AMC 12A Problem 1'
			]);
			expect(await titles(of2026)).toEqual(['2026 AMC 12A Problem 1']);
			expect(await titles({ ...of2026, q: 'amc 10 2018 a 1' })).toEqual([]);
		});

		it('finds a problem of the chosen contest by its number alone', async () => {
			expect(await titles({ q: 'problem 10', competitions: ['amc10'] })).toEqual([
				'2018 AMC 10A Problem 10'
			]);
		});

		it('decides between equals in the other orders', async () => {
			const { items } = await papers.searchProblems({ competitions: ['amc10'], q: 'find' });
			expect(ids(items)).toEqual(['p1', 'p2']);
			const unrated = withPapers();
			for (const problem of unrated.problems) problem.difficulty = null;
			const db = await make(unrated);
			for (const sort of ['easiest', 'hardest'] as const) {
				const chosen = { competitions: ['amc12'], sort };
				expect(ids((await db.searchProblems(chosen)).items), sort).toEqual(['p1', 'p2', 'p3']);
			}
		});

		it('is kept from page to page, both ways', async () => {
			for (const sort of ['newest', 'oldest', 'easiest', 'relevance'] as const) {
				const filters: ProblemFilters = {
					competitions: ['amc10'],
					sort,
					...(sort === 'relevance' ? { q: 'amc 10' } : {})
				};
				const all = await titles(filters);
				let page = await papers.searchProblems(filters, { limit: 4 });
				const pages = [page];
				while (page.nextCursor) {
					page = await papers.searchProblems(filters, { cursor: page.nextCursor, limit: 4 });
					pages.push(page);
				}
				expect(pages.flatMap(({ items }) => items.map(({ title }) => title))).toEqual(all);
				for (const expected of pages.slice(0, -1).reverse()) {
					page = await papers.searchProblems(filters, { cursor: page.prevCursor, limit: 4 });
					expect(ids(page.items)).toEqual(ids(expected.items));
					expect(page.start).toBe(expected.start);
				}
			}
		});

		it('is in a list of all contests the first year of each, what has no number behind', async () => {
			const known = ids((await papers.searchProblems({}, { limit: 50 })).items);
			expect(known.slice(-7)).toEqual(['p1', 'f2', 'f3', 'p2', 'p3', 'f4', 'p4']);
		});
	});

	describe('searchProblems: a paper that is named', () => {
		// was: with "2018 AMC 10A" every problem whose text has an "a" and a "10" in it
		it('is all there is, and not what has its words in it', async () => {
			const db = await make(
				withTexts({ p5: [['en', 'In the AMC 10 of 2018 a triangle and a tournament were set.']] })
			);
			const found = await db.searchProblems({ q: 'AMC 10 2018 A' });
			expect(ids(found.items)).toEqual(['p1', 'p2']);
			expect(found.total).toBe(2);
			// not named to the end it may be words
			expect(ids((await db.searchProblems({ q: 'amc 10' })).items)).toContain('p5');
		});

		it('has the problems of a range of numbers', async () => {
			expect(ids((await search({ q: 'amc 10 2018 a 1-2' })).items)).toEqual(['p1', 'p2']);
			expect(ids((await search({ q: 'amc 10 2019 b 2-4' })).items)).toHaveLength(3);
		});
	});

	describe('searchProblems: every language', () => {
		// was: only the default text was read, and an English text beside a French one was not found
		it('finds a problem by the words of any of its texts, once, and shows that text', async () => {
			const { items, total } = await search({ q: 'vainqueur' });
			expect(total).toBe(1);
			expect(items[0]).toMatchObject({
				id: idOf('p5'),
				statementLanguage: 'fr',
				statementHtml: '<p>FR</p>',
				isDefaultText: false
			});
		});

		it('shows the English text before another that is not the default either', async () => {
			const data = withTexts({
				p5: [
					['fr', 'Montrer que tout tournoi a un vainqueur.'],
					['de', 'Oslo Oslo Oslo.'],
					['en', 'The Bank of Oslo issues coins.']
				]
			});
			const { items } = await (await make(data)).searchProblems({ q: 'oslo' });
			expect(items.map((item) => item.statementLanguage)).toEqual(['en']);
		});

		// was: "prime" began with problems in Italian and French
		it('finds English texts before all others', async () => {
			const data = withTexts({
				p5: [['fr', 'Un nombre prime, un autre nombre prime, et un prime encore.']],
				p1: [['en', 'Find a prime.']]
			});
			const db = await make(data);
			const { items } = await db.searchProblems({ q: 'prime' });
			expect(ids(items)).toEqual(['p1', 'p3', 'p5']);
			const paged = await db.searchProblems({ q: 'prime' }, { limit: 2 });
			const next = await db.searchProblems({ q: 'prime' }, { limit: 2, cursor: paged.nextCursor });
			expect(ids(next.items)).toEqual(['p5']);
		});

		it('shows the usual text when it matches too, or when the name was found', async () => {
			for (const q of ['tournament', 'imo 2020', 'imo-2020-1']) {
				const { items, total } = await search({ q });
				expect(total, q).toBe(1);
				expect(items[0], q).toMatchObject({ statementLanguage: 'en', isDefaultText: true });
			}
		});
	});

	describe('searchProblems: names', () => {
		const first = async (q: string) => ids((await search({ q })).items)[0];

		// was: every one of these found nothing, or something else first
		it('finds a problem by the usual ways to name it', async () => {
			for (const q of ['2018 AMC 10A Problem 1', 'AMC10 2018 A 1', 'amc10-2018-a-1', 'OLD10-1']) {
				expect(await first(q), q).toBe('p1');
			}
			for (const q of ['IMO 2020 1', 'imo 2020 p1']) expect(await first(q), q).toBe('p5');
			expect(await first('old12-1')).toBe('p2');
		});

		it('finds a paper, by any name of its competition, in printed order', async () => {
			for (const q of [
				'AMC 10 2018 A',
				'2018 AMC 10A',
				'amc10a 2018',
				'American contest ten 2018'
			]) {
				expect(ids((await search({ q })).items), q).toEqual(['p1', 'p2']);
			}
			// "2018" is in the statement of p3, which does not put it first any more
			expect(ids((await search({ q: 'AMC 12 2018 A' })).items)).toEqual(['p2', 'p3']);
			expect(await search({ q: 'AMC 12 2018 A' })).toMatchObject({ isClosest: false });
			// was: nothing, for a number the paper does not have
			const page = await search({ q: 'AMC 12 2018 A 19' });
			expect(ids(page.items)).toEqual(['p2', 'p3']);
			expect(page).toMatchObject({ isClosest: true });
		});

		it('files a problem under the paper that was named', async () => {
			const { items } = await search({ q: 'AMC 10 2018 A' });
			expect(items[1]).toMatchObject({ title: '2018 AMC 10A Problem 2' });
			expect(items[1].appearance.slug).toBe('amc10-2018-a-2');
		});

		it('finds a competition', async () => {
			expect(ids((await search({ q: 'International Olympiad' })).items)).toEqual(['p5']);
		});

		it('finds the problems of every contest with the word in its name, few or many', async () => {
			for (const count of [3, 24]) {
				const data = testData();
				const cups = Array.from({ length: count }, (_, index) => ({
					id: `c-cup-${index}`,
					slug: `cup-${index}`,
					organisationId: 'o-maa',
					name: `Zenith Cup ${String.fromCharCode(65 + index)}`,
					shortName: `Zenith ${String.fromCharCode(65 + index)}`,
					aliases: []
				}));
				const places = cups.map(({ id }, index) => ({
					problemId: idOf(['p1', 'p3', 'p4'][index % 3]),
					competitionId: id,
					contestId: null,
					label: null,
					printedLabel: null,
					ordinal: null,
					primary: false,
					sourceUrl: null
				}));
				const other = await make({
					...data,
					competitions: [...data.competitions, ...cups],
					appearances: [...data.appearances, ...places]
				});
				const all = await other.searchProblems({ q: 'zenith' });
				expect(ids(all.items).sort(), `${count} contests`).toEqual(['p1', 'p3', 'p4']);
				expect(all.total).toBe(3);
				const [algebra] = (await other.searchProblems({ q: 'zenith', topics: ['algebra'] })).items;
				expect(algebra.id).toBe(idOf('p1'));
			}
		});

		it('keeps the filters', async () => {
			expect(ids((await search({ q: 'amc 10', topics: ['algebra'] })).items)).toEqual(['p1']);
			expect((await search({ q: 'amc10-2018-a-1', yearFrom: 2019 })).total).toBe(0);
		});

		it('never finds a hidden problem', async () => {
			for (const q of ['imo-2020-2', 'OLDIMO-2', 'IMO 2020 2']) {
				expect(ids((await search({ q })).items), q).not.toContain('p6');
			}
		});

		it('pages through what a name and what its words found', async () => {
			const all = ids((await search({ q: 'amc 10 2019' })).items);
			expect(all).toEqual(['p4', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8']);
			const seen: string[] = [];
			let cursor: string | null = null;
			do {
				const page = await db.searchProblems({ q: 'amc 10 2019' }, { cursor, limit: 3 });
				seen.push(...ids(page.items));
				cursor = page.nextCursor;
			} while (cursor);
			expect(seen).toEqual(all);
		});
	});

	describe('searchProblems: keyset pagination', () => {
		it('walks forward through every result exactly once', async () => {
			const seen: string[] = [];
			let cursor: string | null = null;
			let pages = 0;
			do {
				const page = await db.searchProblems({}, { cursor, limit: 5 });
				expect(page.total).toBe(12);
				seen.push(...ids(page.items));
				cursor = page.nextCursor;
				pages++;
			} while (cursor);
			expect(pages).toBe(3);
			expect(seen).toEqual(KNOWN);
		});

		it('walks backward to the same pages', async () => {
			const first = await db.searchProblems({}, { limit: 5 });
			const second = await db.searchProblems({}, { cursor: first.nextCursor, limit: 5 });
			const third = await db.searchProblems({}, { cursor: second.nextCursor, limit: 5 });
			expect(third.nextCursor).toBeNull();
			expect(ids(third.items)).toEqual(KNOWN.slice(10));

			const backToSecond = await db.searchProblems({}, { cursor: third.prevCursor, limit: 5 });
			expect(ids(backToSecond.items)).toEqual(ids(second.items));
			const backToFirst = await db.searchProblems(
				{},
				{ cursor: backToSecond.prevCursor, limit: 5 }
			);
			expect(ids(backToFirst.items)).toEqual(ids(first.items));
			expect(backToFirst.prevCursor).toBeNull();
		});

		it('paginates every sort order consistently', async () => {
			for (const sort of ['known', 'newest', 'oldest', 'easiest', 'hardest'] as const) {
				const all = ids((await search({ sort })).items);
				const seen: string[] = [];
				let cursor: string | null = null;
				do {
					const page = await db.searchProblems({ sort }, { cursor, limit: 4 });
					seen.push(...ids(page.items));
					cursor = page.nextCursor;
				} while (cursor);
				expect(seen, sort).toEqual(all);
			}
		});

		it('starts over on a cursor that is invalid or belongs to another sort', async () => {
			const first = await db.searchProblems({}, { limit: 5 });
			for (const cursor of ['garbage', '', 'e30', '!!!', null, undefined]) {
				const page = await db.searchProblems({}, { cursor, limit: 5 });
				expect(ids(page.items)).toEqual(ids(first.items));
			}
			const other = await db.searchProblems(
				{ sort: 'oldest' },
				{ cursor: first.nextCursor, limit: 5 }
			);
			expect(ids(other.items).slice(0, 2)).toEqual(['p1', 'p2']);
		});

		it('clamps the page size', async () => {
			expect((await db.searchProblems({}, { limit: 0 })).items).toHaveLength(1);
			expect((await db.searchProblems({}, { limit: -3 })).items).toHaveLength(1);
			expect((await db.searchProblems({}, { limit: 10_000 })).items).toHaveLength(12);
			expect((await db.searchProblems({})).items).toHaveLength(12);
		});

		it('returns an empty page with no cursors when nothing matches', async () => {
			const page = await search({ q: 'zzzz-no-such-word' });
			expect(page).toEqual({
				items: [],
				cursor: null,
				nextCursor: null,
				prevCursor: null,
				total: 0,
				start: 0,
				isClosest: false
			});
		});

		// was: a stale cursor gave "12 problems" above an empty list
		it('answers a cursor beyond the end of a narrowed list with the first page', async () => {
			const newest = { sort: 'newest' } as const;
			const first = await db.searchProblems(newest, { limit: 5 });
			const second = await db.searchProblems(newest, { cursor: first.nextCursor, limit: 5 });
			const third = await db.searchProblems(newest, { cursor: second.nextCursor, limit: 5 });
			expect(third.cursor).toBe(second.nextCursor);
			// 2019 and later is NEWEST.slice(0, 9): the third page's cursor lies beyond all of it
			const narrowed = await db.searchProblems(
				{ ...newest, yearFrom: 2019 },
				{ cursor: second.nextCursor, limit: 5 }
			);
			expect(narrowed.total).toBe(9);
			expect(ids(narrowed.items)).toEqual(NEWEST.slice(0, 5));
			expect(narrowed.cursor).toBeNull();
			expect(narrowed.start).toBe(0);
		});

		it('reports no cursor for the first page, however it was asked for', async () => {
			const first = await db.searchProblems({}, { limit: 5 });
			expect(first.cursor).toBeNull();
			const unusable = ['garbage', 'abc', 'e30', '!!!'];
			for (const cursor of unusable) {
				const page = await db.searchProblems({}, { cursor, limit: 5 });
				expect(ids(page.items), cursor).toEqual(ids(first.items));
				expect(page.cursor, cursor).toBeNull();
			}
		});

		it('gives every page one canonical cursor, whichever way it was reached', async () => {
			for (const sort of ['newest', 'oldest', 'easiest', 'hardest'] as const) {
				const forward: { cursor: string | null; items: string[] }[] = [];
				let next: string | null = null;
				let last = await db.searchProblems({ sort }, { limit: 5 });
				for (;;) {
					const page = await db.searchProblems({ sort }, { cursor: next, limit: 5 });
					// asking with the forward cursor: it IS the canonical one
					expect(page.cursor).toBe(next);
					forward.push({ cursor: page.cursor, items: ids(page.items) });
					last = page;
					if (!page.nextCursor) break;
					next = page.nextCursor;
				}
				expect(forward).toHaveLength(3);

				// walking back with prevCursor lands on the same pages under the same canonical cursor
				let page = last;
				for (let index = forward.length - 2; index >= 0; index--) {
					page = await db.searchProblems({ sort }, { cursor: page.prevCursor, limit: 5 });
					expect(ids(page.items)).toEqual(forward[index].items);
					expect(page.cursor).toBe(forward[index].cursor);
				}
				expect(page.cursor).toBeNull();
			}
		});
	});

	describe('searchProblems: place in the list', () => {
		it('counts the problems before a page, whichever way it was reached', async () => {
			for (const filters of [{}, { sort: 'oldest' }, { q: 'amc 10 2019' }] as ProblemFilters[]) {
				const { total } = await db.searchProblems(filters, { limit: 1 });
				const pages = [await db.searchProblems(filters, { limit: 5 })];
				while (pages.at(-1)!.nextCursor) {
					pages.push(
						await db.searchProblems(filters, { limit: 5, cursor: pages.at(-1)!.nextCursor })
					);
				}
				expect(pages.map(({ start }) => start)).toEqual(pages.map((_, index) => index * 5));
				expect(pages.at(-1)!.start + pages.at(-1)!.items.length).toBe(total);
				for (const [index, page] of pages.entries()) {
					if (!page.prevCursor) continue;
					const back = await db.searchProblems(filters, { limit: 5, cursor: page.prevCursor });
					expect(back.start).toBe(pages[index - 1].start);
				}
			}
		});

		it('starts at the first with a cursor that is none', async () => {
			for (const cursor of ['garbage', 'e30']) {
				expect((await db.searchProblems({}, { cursor, limit: 5 })).start).toBe(0);
			}
		});
	});

	describe('searchProblems: filters', () => {
		it('searches titles and statements, requiring every word', async () => {
			expect(ids((await search({ q: 'triangle' })).items).sort()).toEqual(['p2', 'p5']);
			expect(ids((await search({ q: 'triangle tournament' })).items)).toEqual(['p5']);
			expect(ids((await search({ q: 'TRIANGLE   Find' })).items)).toEqual(['p2']);
			expect(ids((await search({ q: 'imo 2020' })).items)).toEqual(['p5']);
		});

		it('finds a word in its American and its British spelling', async () => {
			const db = await make(
				withTexts({
					p1: [['en', 'The circumcenter has the color red.']],
					p3: [['en', 'The circumcentre has the colour blue.']]
				})
			);
			for (const q of ['circumcenter', 'circumcentre', 'colour', 'color circumcentre']) {
				expect(ids((await db.searchProblems({ q })).items).sort(), q).toEqual(['p1', 'p3']);
			}
		});

		it('matches parts of words, ignoring case', async () => {
			expect(ids((await search({ q: 'TOURNA' })).items)).toEqual(['p5']);
		});

		// was: "x+1" and "x + 1" found different problems
		it('finds a formula however it is spaced', async () => {
			const db = await make(
				withTexts({
					p1: [['en', 'Prove that $ab+1$ divides $a^2+b^2$.']],
					p3: [['en', 'When does $ab + 1$ divide $a^2 + b^2$?']]
				})
			);
			for (const q of ['ab+1', 'ab + 1', 'ab +1', '"ab + 1"', 'ab+1 a^2+b^2']) {
				expect(ids((await db.searchProblems({ q })).items).sort(), q).toEqual(['p1', 'p3']);
			}
		});

		// was: every "the" of a sentence copied from a problem was looked for, in twenty languages
		it('finds the problem of a sentence with many short words', async () => {
			const db = await make(
				withTexts({
					p1: [
						['en', 'Let $D$ be a point on the side $BC$ of a triangle, and let $E$ be on $AD$.'],
						['fr', 'Soit $D$ un point du côté $BC$.']
					]
				})
			);
			const q = 'let D be a point on the side BC of a triangle, and let E be on AD';
			expect(ids((await db.searchProblems({ q })).items)).toEqual(['p1']);
		});

		it('takes a word said sixty times once', async () => {
			const once = await search({ q: 'triangle find' });
			const often = await search({ q: `${'triangle '.repeat(60)}find` });
			expect(once.total).toBeGreaterThan(0);
			expect(often).toEqual(once);
		});

		it('searches TeX source', async () => {
			expect(ids((await search({ q: '\\sin' })).items)).toEqual(['p2']);
		});

		it('keeps a quoted phrase together', async () => {
			expect(ids((await search({ q: '"two numbers"' })).items)).toEqual(['p1']);
			expect(ids((await search({ q: '"numbers two"' })).items)).toEqual([]);
		});

		it('does not search a statement it may not show', async () => {
			// p4 is link_only and its text contains "triangle"; its title is still searchable
			expect(ids((await search({ q: 'never' })).items)).toEqual([]);
			expect(ids((await search({ q: 'amc 10 2019 b problem 1' })).items)).toContain('p4');
		});

		it('filters by competition and files a shared problem under the matching paper', async () => {
			const page = await search({ competitions: ['amc10'], yearTo: 2018 });
			expect(ids(page.items)).toEqual(['p1', 'p2']);
			const shared = page.items[1];
			expect(shared.title).toBe('2018 AMC 10A Problem 2');
			expect(shared.appearance.slug).toBe('amc10-2018-a-2');
			expect(shared.slug).toBe('amc12-2018-a-1'); // canonical slug does not move
		});

		it('matches any of several competitions', async () => {
			expect((await search({ competitions: ['amc12', 'imo'] })).total).toBe(3);
			expect((await search({ competitions: ['no-such'] })).total).toBe(0);
		});

		it('filters by an inclusive year range, open on either side', async () => {
			expect((await search({ yearFrom: 2019, yearTo: 2019 })).total).toBe(8);
			expect(ids((await search({ yearFrom: 2020 })).items)).toEqual(['p5']);
			expect((await search({ yearTo: 2018 })).total).toBe(3);
		});

		it('requires competition and year to hold for the same paper', async () => {
			expect((await search({ competitions: ['amc12'], yearFrom: 2019 })).total).toBe(0);
		});

		it('matches a parent topic for its subtopics', async () => {
			expect(ids((await search({ topics: ['geometry'] })).items)).toEqual(['p2']);
			expect(ids((await search({ topics: ['geometry/trigonometry'] })).items)).toEqual(['p2']);
			expect(ids((await search({ topics: ['algebra', 'number-theory'] })).items)).toEqual([
				'p1',
				'p3'
			]);
		});

		it('asks for every topic, or any, or a topic there is not', async () => {
			const data = testData();
			data.problems.find(({ id }) => id === idOf('p3'))!.topics = ['number-theory', 'algebra'];
			const both = await make(data);
			const found = async (topics: string[], everyTopic?: boolean) =>
				ids((await both.searchProblems({ topics, everyTopic })).items);
			expect(await found(['algebra', 'number-theory'])).toEqual(['p1', 'p3']);
			expect(await found(['algebra', 'number-theory'], true)).toEqual(['p3']);
			expect(await found(['algebra', 'geometry'], true)).toEqual([]);
			expect(await found(['algebra', 'no-such-topic'], true)).toEqual([]);
			expect(await found(['geometry', 'geometry/trigonometry'], true)).toEqual(['p2']);
		});

		it('filters by difficulty and leaves unrated problems out of a range', async () => {
			expect(ids((await search({ difficultyMin: 5 })).items)).toEqual(['p5', 'p3']);
			expect(ids((await search({ difficultyMax: 2 })).items)).toEqual(['p1', 'p2']);
			expect(ids((await search({ difficultyMin: 2, difficultyMax: 2 })).items)).toEqual(['p2']);
			expect(ids((await search({ difficultyMin: 1 })).items)).not.toContain('p4');
		});

		it('filters by answer type', async () => {
			expect(ids((await search({ answerTypes: ['integer'] })).items)).toEqual(['p3']);
			expect(ids((await search({ answerTypes: ['numerical'] })).items)).toEqual(['f7']);
		});

		it('calls a problem a proof that needs a written argument, whatever its answer', async () => {
			expect(ids((await search({ answerTypes: ['proof'] })).items)).toEqual(['p5', 'f6']);
			expect(ids((await search({ answerTypes: ['short-answer'] })).items)).toEqual([]);
			expect(ids((await search({ answerTypes: ['integer', 'proof'] })).items).toSorted()).toEqual([
				'f6',
				'p3',
				'p5'
			]);
			const problem = (await db.getProblem('amc10-2019-b-6'))!;
			// its result alone is not what it asks for
			expect(problem).toMatchObject({ answerType: 'proof', hasAnswer: false });
		});

		it('says of no kind that a problem is of it whose type is not known', async () => {
			const kinds = ANSWER_KINDS.map(({ kind }) => kind);
			const found = ids((await search({ answerTypes: kinds })).items);
			expect(found).not.toContain('f8');
			expect((await db.getProblem('amc10-2019-b-8'))!.answerType).toBeNull();
		});

		it('filters by language and returns the statement in it', async () => {
			const french = await search({ language: 'fr' });
			expect(ids(french.items)).toEqual(['p5']);
			expect(french.items[0].statementHtml).toBe('<p>FR</p>');
			expect(french.items[0].statementLanguage).toBe('fr');
			expect((await search({ language: 'de' })).total).toBe(0);
			// text search follows the language
			expect((await search({ language: 'fr', q: 'vainqueur' })).total).toBe(1);
			expect((await search({ language: 'fr', q: 'triangle' })).total).toBe(0);
			expect((await search({ language: 'en', q: 'vainqueur' })).total).toBe(0);
		});

		it('combines filters', async () => {
			expect(
				ids(
					(await search({ q: 'filler', yearFrom: 2019, difficultyMin: 3.5, sort: 'hardest' })).items
				)
			).toEqual(['f8', 'f7']);
		});
	});

	// what a query means is specified in `query-reading.spec.ts` and `directory.spec.ts`: here only
	// that a backend asks its own contests, papers and topics
	describe('understanding a query', () => {
		it('turns the contests, topics and years in it into filters', async () => {
			expect(await db.understand({ q: 'amc 10 trigonometry' })).toEqual({
				competitions: ['amc10'],
				topics: ['geometry/trigonometry']
			});
			expect(await db.understand({ q: 'american contest ten 2018' })).toEqual({
				competitions: ['amc10'],
				yearFrom: 2018,
				yearTo: 2018
			});
			// a contest of which nothing is held
			for (const q of ['AMC 10 2018 A', 'imo 2020 p1', 'nothing', 'triangle']) {
				expect(await db.understand({ q }), q).toEqual({ q });
			}
		});

		it('offers the papers and contests a search is near to', async () => {
			expect(await db.listOffers({ q: 'AMC 10 2018 A' })).toEqual([
				{
					...{ kind: 'paper', slug: 'amc10-2018-a', name: '2018 AMC 10A' },
					...{ problemCount: 2, fullCount: 25 }
				}
			]);
			expect(await db.listOffers({ competitions: ['amc10'] })).toEqual([
				{ kind: 'competition', slug: 'amc10', name: 'AMC 10', paperCount: 2 }
			]);
			expect(await db.listOffers({ q: 'triangle' })).toEqual([]);
		});

		it('knows the names it may have been meant to spell', async () => {
			expect(await db.correctSpelling('trigonometri')).toBe('trigonometry');
			expect(await db.correctSpelling('triangle')).toBeNull();
		});

		it('suggests contests, papers and topics while a query is typed', async () => {
			const suggested = (await db.suggest('amc 10 2019', {})).map(({ href }) => href);
			expect(suggested).toEqual(['/contest/amc10-2019-b']);
			expect((await db.suggest('trig', { competitions: ['amc12'] }))[0]).toEqual({
				kind: 'topic',
				name: 'Trigonometry',
				detail: 'Geometry',
				href: '/search?q=Trigonometry&competition=amc12'
			});
			// of these nothing is held
			expect(await db.suggest('noth', {})).toEqual([]);
		});
	});

	describe('problem summaries', () => {
		it('carry what a card needs', async () => {
			const [first] = (await search({ q: '\\sin' })).items;
			expect(first).toMatchObject({
				id: idOf('p2'),
				slug: 'amc12-2018-a-1',
				title: '2018 AMC 12A Problem 1',
				answerType: 'select:single',
				difficulty: 2,
				subjects: [{ slug: 'geometry', name: 'Geometry' }],
				topics: [{ slug: 'geometry/trigonometry', name: 'Trigonometry', parent: 'geometry' }],
				languages: ['en'],
				displayPolicy: 'full',
				statementLanguage: 'en'
			});
			expect(first.appearance).toEqual({
				competition: { slug: 'amc12', shortName: 'AMC 12' },
				organisation: { slug: 'maa', shortName: 'MAA' },
				contest: { slug: 'amc12-2018-a', name: '2018 AMC 12A', year: 2018, paper: 'A' },
				label: '1',
				printedLabel: null,
				ordinal: 1,
				slug: 'amc12-2018-a-1',
				sourceUrl: null
			});
		});

		// was: a paper of four figures grew by 824 pixels while they loaded
		it('give a figure its size, so that the page has room for it before it has loaded', async () => {
			const [first] = (await search({ q: '\\sin' })).items;
			expect(first.statementHtml).toMatch(/<img [^>]*width="120" height="80"/);
		});

		it('withhold the statement of a link-only problem', async () => {
			const linkOnly = (await search({})).items.find((item) => item.id === idOf('p4'))!;
			expect(linkOnly.displayPolicy).toBe('link_only');
			expect(linkOnly.statementHtml).toBeNull();
			expect(linkOnly.appearance.sourceUrl).toBe('https://source.example/4');
		});

		it('never contain an answer', async () => {
			const everything = JSON.stringify([
				await search({}),
				await db.getProblem('amc12-2018-a-2'),
				await db.getContest('amc12-2018-a')
			]);
			expect(everything).not.toContain(SECRET);
			expect(everything).not.toContain('"accepted"');
		});
	});

	describe('getProblem', () => {
		it('finds a problem by its canonical slug', async () => {
			const problem = (await db.getProblem('amc12-2018-a-1'))!;
			expect(nameOf(problem.id)).toBe('p2');
			expect(problem.slug).toBe('amc12-2018-a-1');
			expect(problem.appearance.slug).toBe('amc12-2018-a-1');
			expect(problem.appearances.map((appearance) => appearance.slug)).toEqual([
				'amc12-2018-a-1',
				'amc10-2018-a-2'
			]);
			expect(problem.provenance.rightsHolder).toBe('Test Organisation');
			expect(problem.hasAnswer).toBe(true);
		});

		it('finds the same problem by its other appearance and stays in that paper', async () => {
			const problem = (await db.getProblem('amc10-2018-a-2'))!;
			expect(nameOf(problem.id)).toBe('p2');
			expect(problem.slug).toBe('amc12-2018-a-1');
			expect(problem.appearance.slug).toBe('amc10-2018-a-2');
			expect(problem.title).toBe('2018 AMC 10A Problem 2');
			// not that of its place here
			expect(problem.difficulty).toBe(2);
			expect(problem.previous).toEqual({ slug: 'amc10-2018-a-1', label: '1' });
			expect(problem.next).toBeNull();
		});

		it('gives the neighbours in the paper', async () => {
			const problem = (await db.getProblem('amc10-2019-b-2'))!;
			expect(problem.previous).toEqual({ slug: 'amc10-2019-b-1', label: '1' });
			expect(problem.next).toEqual({ slug: 'amc10-2019-b-3', label: '3' });
			expect((await db.getProblem('amc10-2019-b-8'))!.next).toBeNull();
		});

		it('resolves legacy slugs and sloppy spellings to an appearance', async () => {
			expect((await db.getProblem('OLD10-1'))!.appearance.slug).toBe('amc10-2018-a-1');
			expect((await db.getProblem('old12-1'))!.appearance.slug).toBe('amc12-2018-a-1');
			expect((await db.getProblem('/AMC10-2018-A-1/'))!.appearance.slug).toBe('amc10-2018-a-1');
		});

		it('returns null for unknown and for hidden problems', async () => {
			expect(await db.getProblem('amc10-2018-a-99')).toBeNull();
			expect(await db.getProblem('')).toBeNull();
			expect(await db.getProblem('amc10-2018-a-99\0')).toBeNull();
			expect(await db.getProblem('imo-2020-2')).toBeNull();
			expect(await db.getProblem('OLDIMO-2')).toBeNull();
		});

		// was: the licence of the rights holder alone, "none stated" beside a data set that has one
		it('gives the licence of every hand the text went through', async () => {
			expect((await db.getProblem('amc12-2018-a-2'))!.provenance.licences).toEqual(
				LAYERED_LICENCES
			);
			expect((await db.getProblem('amc12-2018-a-1'))!.provenance.licences).toEqual([]);
		});

		it('credits a statement in a list as on its own page', async () => {
			const [listed] = (await search({ q: 'amc12-2018-a-2' })).items;
			expect(listed.attribution).toBe('Problem © Test Organisation.');
			const problem = (await db.getProblem('amc12-2018-a-2'))!;
			expect(problem.attribution).toBe(listed.attribution);
			// which also says where the text is from
			expect(problem.provenance.credit).toBe(
				'Problem © Test Organisation. Text from Licensed Archive.'
			);
		});

		it('withholds a link-only statement but keeps the provenance', async () => {
			const problem = (await db.getProblem('amc10-2019-b-1'))!;
			expect(problem.statementHtml).toBeNull();
			expect(problem.provenance.displayPolicy).toBe('link_only');
			expect(problem.provenance.sourceUrl).toBe('https://source.example/page');
		});

		// was: a problem set in German was shown in German, with its English text a click away
		it('returns the requested language, else English, else the original', async () => {
			const data = withTexts({
				p5: [
					['de', 'Beweise es.'],
					['en', 'Prove it.']
				],
				p3: [
					['de', 'Wie viele?'],
					['ru', 'Сколько?']
				]
			});
			const db = await make(data);
			const shown = async (slug: string, language?: string) =>
				db.getProblem(slug, { language }).then((problem) => ({ ...problem }));
			const german = { statementLanguage: 'de', originalLanguage: 'de' };
			expect(await shown('imo-2020-1')).toMatchObject({
				statementLanguage: 'en',
				isDefaultText: true,
				languages: ['de', 'en'],
				originalLanguage: 'de'
			});
			expect(await shown('imo-2020-1', 'de')).toMatchObject({ ...german, isDefaultText: false });
			expect(await shown('amc12-2018-a-2')).toMatchObject({ ...german, isDefaultText: true });
		});

		it('returns the requested language where there is a text in it', async () => {
			expect((await db.getProblem('imo-2020-1', { language: 'fr' }))!.statementHtml).toBe(
				'<p>FR</p>'
			);
			expect((await db.getProblem('imo-2020-1', { language: 'de' }))!.statementHtml).toBe(
				'<p>EN</p>'
			);
			expect((await db.getProblem('imo-2020-1'))!.languages).toEqual(['en', 'fr']);
		});

		it('says when there is no answer key', async () => {
			expect((await db.getProblem('imo-2020-1'))!.hasAnswer).toBe(false);
		});
	});

	// was: a problem without a number was in no list, no search and no count, and had no page
	describe('getSource', () => {
		it('gives the text of a problem in one of its languages, as it is kept', async () => {
			expect((await db.getSource('imo-2020-1', 'fr'))!.body).toBe(
				'Montrer que tout tournoi a un vainqueur.'
			);
			for (const slug of ['amc12-2018-a-1', 'AMC10-2018-A-2', 'old12-1']) {
				expect((await db.getSource(slug, 'en'))!.body, slug).toBe(
					'A triangle has angle $\\theta$. Find $\\sin\\theta$.'
				);
			}
		});

		it('gives no more than the page of the problem shows, and no answer', async () => {
			expect(await db.getSource('imo-2020-1', 'de')).toBeNull();
			// shown without its text, hidden, unknown
			for (const slug of ['amc10-2019-b-1', 'imo-2020-2', 'amc10-2018-a-99', '\0']) {
				expect(await db.getSource(slug, 'en'), slug).toBeNull();
			}
			expect(JSON.stringify(await db.getSource('amc12-2018-a-2', 'en'))).not.toContain(SECRET);
		});
	});

	describe('problems whose place is known in part', () => {
		let partly: VodbBackend;
		beforeAll(async () => {
			partly = await make(partlyPlacedData());
		});
		const found = async (filters: ProblemFilters) =>
			(await partly.searchProblems(filters, { limit: 50 })).items;

		it('come after the numbered ones of their paper, those without a paper last', async () => {
			const newest = ['p5', 'p4', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'u2', 'u1'];
			newest.push('p1', 'p2', 'p3', 'u4', 'u3');
			expect(ids(await found({ sort: 'newest' }))).toEqual(newest);
			// "Problem from HMMT" is not what people know
			const [numbered, others] = [false, true].map((isUnnumbered) =>
				newest.filter((name) => name.startsWith('u') === isUnnumbered && name !== 'p4')
			);
			expect(ids(await found({}))).toEqual([...numbered, ...others, 'p4']);
		});

		it('are paged through like any others, in every sort order', async () => {
			for (const sort of ['known', 'newest', 'oldest', 'easiest', 'hardest'] as const) {
				const seen: string[] = [];
				let cursor: string | null = null;
				do {
					const page = await partly.searchProblems({ sort }, { cursor, limit: 3 });
					expect(page.total).toBe(16);
					expect(page.cursor).toBe(cursor);
					seen.push(...ids(page.items));
					cursor = page.nextCursor;
				} while (cursor);
				expect(seen, sort).toEqual(ids(await found({ sort })));
				expect(new Set(seen).size, sort).toBe(16);
			}
		});

		it('are found by their text, by the name of their place and by filters', async () => {
			expect(ids(await found({ q: 'orphan' })).sort()).toEqual(['u1', 'u2', 'u3', 'u4']);
			for (const q of ['orphan 2019 amc 10b', 'orphan amc 2019']) {
				expect(ids(await found({ q })).sort()).toEqual(['u1', 'u2']);
			}
			expect(ids(await found({ competitions: ['nothing'] })).sort()).toEqual(['u3', 'u4']);
			// a year that is not known is in no range
			expect(ids(await found({ q: 'orphan', yearFrom: 2019 })).sort()).toEqual(['u1', 'u2']);
			expect(await found({ competitions: ['nothing'], yearFrom: 1800 })).toEqual([]);
		});

		it('are named after the deepest place that is known', async () => {
			const [inPaper] = await found({ q: 'u2' });
			expect(inPaper).toMatchObject({
				title: '2019 AMC 10B',
				appearance: { label: null, printedLabel: 'O9', contest: { slug: 'amc10-2019-b' } }
			});
			const [inCompetition] = await found({ q: 'u3' });
			expect(inCompetition).toMatchObject({
				title: 'NO',
				appearance: {
					label: null,
					printedLabel: '1988 Nothing',
					contest: null,
					competition: { slug: 'nothing', shortName: 'NO' },
					organisation: { slug: 'empty', shortName: 'EO' }
				}
			});
		});

		it('are filed under the place that matches the filter, at their one address', async () => {
			const [primary] = await found({ q: 'u4' });
			const [filed] = await found({ q: 'orphan u4', competitions: ['nothing'] });
			expect(primary.title).toBe('2018 AMC 12A');
			expect(filed.title).toBe('NO');
			expect(filed.appearance.slug).toBe(primary.slug);
		});

		it('have a page at the address the lists give', async () => {
			for (const item of await found({ q: 'orphan' })) {
				const problem = (await partly.getProblem(item.appearance.slug))!;
				expect(problem.id).toBe(item.id);
				expect(problem.title).toBe(item.title);
				expect(problem.appearance.slug).toBe(item.slug);
				expect(problem.statementHtml).toContain('Orphan');
			}
			expect(nameOf((await partly.getProblem('old-u1'))!.id)).toBe('u1');
			const alone = (await partly.getProblem('old-u3'))!;
			expect(alone).toMatchObject({ previous: null, next: null, hasAnswer: true });
		});

		it('follow the numbered problems on the page of their paper', async () => {
			const contest = (await partly.getContest('amc10-2019-b'))!;
			expect(contest.problemCount).toBe(10);
			expect(contest.entries.map((entry) => entry.label).slice(-3)).toEqual(['8', null, null]);
			expect(ids(contest.entries.map((entry) => entry.problem)).slice(-3)).toEqual([
				'f8',
				'u2',
				'u1'
			]);
			const last = (await partly.getProblem('amc10-2019-b-8'))!;
			expect(last.next).toEqual({ slug: contest.entries[8].problem.slug, label: null });
			const first = (await partly.getProblem(last.next!.slug))!;
			expect(first.previous).toEqual({ slug: 'amc10-2019-b-8', label: '8' });
		});

		it('are counted with their competition, which is listed also when no paper is known', async () => {
			const nothing = (await partly.getCompetition('nothing'))!;
			expect(nothing).toMatchObject({
				contestCount: 0,
				problemCount: 2,
				firstYear: null,
				lastYear: null,
				editions: []
			});
			expect(await partly.getCompetition('amc10')).toMatchObject({
				contestCount: 2,
				problemCount: 12
			});
			const listed = (await partly.listCompetitions()).flatMap((group) => group.competitions);
			expect(listed.map(({ slug, problemCount }) => [slug, problemCount])).toEqual([
				['nothing', 2],
				['imo', 1],
				['amc10', 12],
				['amc12', 3]
			]);
			const facets = await partly.listFacets();
			expect(facets.competitions.map(({ slug }) => slug)).toContain('nothing');
		});

		it('are in every count of the database', async () => {
			expect(await partly.getStats()).toMatchObject({
				problems: 16,
				contests: 4,
				competitions: 4
			});
			const sources = await partly.listSources();
			expect(sources.reduce((sum, source) => sum + source.problems, 0)).toBe(16);
		});
	});

	describe('revealAnswer', () => {
		it('returns every accepted answer, and the remark on the key once', async () => {
			expect(await db.revealAnswer(idOf('p2'))).toMatchObject({
				accepted: ['B', 'D'],
				note: 'Both answers were accepted'
			});
		});

		it('returns the key of a problem', async () => {
			expect(await db.revealAnswer(idOf('p3'))).toEqual({
				type: 'number:integer',
				accepted: [SECRET],
				choices: null,
				note: null
			});
			expect(await db.revealAnswer(idOf('p1'))).toEqual({
				type: 'select:single',
				accepted: ['C'],
				choices: ['A', 'B', 'C', 'D', 'E'],
				note: null
			});
		});

		it('returns null for proofs, unknown ids and hidden problems', async () => {
			expect(await db.revealAnswer(idOf('p5'))).toBeNull();
			expect(await db.revealAnswer('nope')).toBeNull();
			expect(await db.revealAnswer(idOf('p6'))).toBeNull();
		});
	});

	describe('browse', () => {
		it('lists a paper in printed order, shared problems included', async () => {
			const contest = (await db.getContest('amc12-2018-a'))!;
			expect(contest.name).toBe('2018 AMC 12A');
			expect(contest.problemCount).toBe(2);
			expect(contest.competition.slug).toBe('amc12');
			expect(contest.organisation?.slug).toBe('maa');
			expect(contest.entries.map((entry) => [entry.label, nameOf(entry.problem.id)])).toEqual([
				['1', 'p2'],
				['2', 'p3']
			]);
			expect(contest.entries[0].problem.title).toBe('2018 AMC 12A Problem 1');
		});

		// was: two problems, as if the contest had had no more
		it('knows how many problems a paper had, where the library does', async () => {
			expect(await db.getContest('amc10-2018-a')).toMatchObject({ problemCount: 2, fullCount: 25 });
			expect((await db.getContest('amc12-2018-a'))!.fullCount).toBeNull();
			const [, { contests }] = (await db.getCompetition('amc10'))!.editions;
			expect(contests).toMatchObject([{ problemCount: 2, fullCount: 25 }]);
			expect((await db.suggest('2018 amc 10', {})).map(({ detail }) => detail)).toContain(
				'2 of 25 problems'
			);
		});

		it('says of each problem of a paper whether it has an answer, and not which', async () => {
			const flags = async (slug: string) =>
				(await db.getContest(slug))!.entries.map(({ hasAnswer }) => hasAnswer);
			expect(await flags('amc12-2018-a')).toEqual([true, true]);
			expect(await flags('imo-2020')).toEqual([false]);
			expect(JSON.stringify(await db.getContest('amc12-2018-a'))).not.toContain(SECRET);
		});

		// was: a paper without positions was ordered by what its source prints, "10" before "2"
		it('lists a paper in the natural order of its numbers', async () => {
			const data = testData();
			const labels = ['10', 'B2', '2a', '1', '9', 'B10', '2'];
			for (const [index, label] of labels.entries()) {
				const place = data.appearances.find(
					({ problemId }) => problemId === idOf(`f${index + 2}`)
				)!;
				Object.assign(place, { label, printedLabel: `Problem ${label}`, ordinal: null });
			}
			data.appearances = data.appearances.filter(({ problemId }) => problemId !== idOf('p4'));
			const unordered = await make(data);
			const contest = (await unordered.getContest('amc10-2019-b'))!;
			expect(contest.entries.map(({ label }) => label)).toEqual([
				'1',
				'2',
				'2a',
				'9',
				'10',
				'B2',
				'B10'
			]);
			const next = (await unordered.getProblem('amc10-2019-b-9'))!.next;
			expect(next).toEqual({ slug: 'amc10-2019-b-10', label: '10' });
		});

		it('leaves hidden problems out of a paper', async () => {
			const contest = (await db.getContest('imo-2020'))!;
			expect(contest.problemCount).toBe(1);
			expect(contest.date).toBe('2020-09-21');
		});

		// was: a problem in Bulgarian led to its paper in English
		it('gives a paper in the language asked for, where it has texts in it', async () => {
			const shown = async (slug: string, language?: string) =>
				(await db.getContest(slug, { language }))!.entries.map(
					({ problem }) => problem.statementLanguage
				);
			expect(await shown('imo-2020')).toEqual(['en']);
			expect(await shown('imo-2020', 'fr')).toEqual(['fr']);
			expect(await shown('amc12-2018-a', 'fr')).toEqual(['en', 'en']);
		});

		it('links neighbouring papers of the same competition', async () => {
			const first = (await db.getContest('amc10-2018-a'))!;
			expect(first.previous).toBeNull();
			expect(first.next).toEqual({
				slug: 'amc10-2019-b',
				name: '2019 AMC 10B',
				year: 2019,
				paper: 'B'
			});
			expect(first.sameYear).toEqual([]);
			expect((await db.getContest('amc10-2019-b'))!.previous?.slug).toBe('amc10-2018-a');
		});

		it('links the same paper of the years around', async () => {
			const data = testData();
			data.contests[2] = { ...data.contests[2], slug: 'amc10-2019-a', paper: 'A' };
			data.contests[2].name = '2019 AMC 10A';
			const papers = await make(data);
			const later = { slug: 'amc10-2019-a', name: '2019 AMC 10A', year: 2019, paper: 'A' };
			expect(await papers.getContest('amc10-2018-a')).toMatchObject({
				yearBefore: null,
				yearAfter: later
			});
			expect((await papers.getContest('amc10-2019-a'))!.yearBefore?.slug).toBe('amc10-2018-a');
			expect(await db.getContest('amc10-2018-a')).toMatchObject({ yearAfter: null });
		});

		// was: "2025 AMC 10" with one problem, beside the papers A and B of that year
		it('tells papers from the problems of a year that are of none of them', async () => {
			const data = partlyPlacedData();
			data.contests.push({
				id: 't-10-19',
				slug: 'amc10-2019',
				competitionId: 'c-10',
				year: 2019,
				paper: null,
				name: '2019 AMC 10',
				editionTitle: '2019 AMC 10',
				date: null
			});
			const place = data.appearances.find(({ problemId }) => problemId === idOf('u1'))!;
			place.contestId = 't-10-19';
			const strays = await make(data);
			const [newest, oldest] = (await strays.getCompetition('amc10'))!.editions;
			expect(newest.contests.map(({ slug, isPaper }) => [slug, isPaper])).toEqual([
				['amc10-2019-b', true],
				['amc10-2019', false]
			]);
			expect(oldest.contests.map(({ isPaper }) => isPaper)).toEqual([true]);
			expect(await strays.getContest('amc10-2019')).toMatchObject({
				isPaper: false,
				problemCount: 1,
				previous: null,
				next: null,
				sameYear: [{ slug: 'amc10-2019-b' }]
			});
			expect((await strays.getContest('amc10-2019-b'))!.previous?.slug).toBe('amc10-2018-a');

			// nor does a search send anybody there as to a paper, though it finds the problem by its place
			const edition = { competitions: ['amc10'], yearFrom: 2019, yearTo: 2019 };
			expect(await strays.listOffers(edition)).toMatchObject([{ slug: 'amc10-2019-b' }]);
			expect(await strays.listOffers({ competitions: ['amc10'] })).toMatchObject([
				{ paperCount: 2 }
			]);
			expect((await strays.suggest('amc 10 2019', {})).map(({ href }) => href)).toEqual([
				'/contest/amc10-2019-b'
			]);
			expect(ids((await strays.searchProblems({ q: 'amc 10 2019' })).items)).toContain('u1');
		});

		it('gives no time where none is known', async () => {
			expect(await db.getContest('amc10-2018-a')).toMatchObject({ time: null, days: [] });
		});

		it('returns null for an unknown paper or competition', async () => {
			expect(await db.getContest('amc10-1999')).toBeNull();
			expect(await db.getCompetition('nope')).toBeNull();
			// was: a NUL in an address (`%00`) answered 500 on Postgres
			expect(await db.getContest('amc10-1999\0')).toBeNull();
			expect(await db.getCompetition('\0')).toBeNull();
		});

		it('returns null for a competition of which nothing is held', async () => {
			expect(await db.getCompetition('nothing')).toBeNull();
		});

		it('files a competition whose organiser is not known under no organisation, last', async () => {
			const data = testData();
			data.competitions[2].organisationId = null;
			const unknown = await make(data);
			const groups = await unknown.listCompetitions();
			expect(groups.map((group) => group.organisation?.slug ?? null)).toEqual(['maa', null]);
			expect(groups[1].competitions.map((competition) => competition.slug)).toEqual(['imo']);
			expect((await unknown.getCompetition('imo'))!.organisation).toBeNull();
			expect((await unknown.getContest('imo-2020'))!.organisation).toBeNull();
			expect((await unknown.getProblem('imo-2020-1'))!.appearance.organisation).toBeNull();
			const facet = (await unknown.listFacets()).competitions.find(({ slug }) => slug === 'imo');
			expect(facet!.organisation).toBeNull();
		});

		it('groups the papers of a competition by year, newest first', async () => {
			const competition = (await db.getCompetition('AMC10'))!;
			expect(competition).toMatchObject({
				slug: 'amc10',
				contestCount: 2,
				problemCount: 10,
				firstYear: 2018,
				lastYear: 2019
			});
			expect(competition.organisation?.country).toBe('US');
			expect(
				competition.editions.map((edition) => [edition.year, edition.contests.map((c) => c.slug)])
			).toEqual([
				[2019, ['amc10-2019-b']],
				[2018, ['amc10-2018-a']]
			]);
		});

		it('lists organisations with their competitions, skipping empty ones', async () => {
			const groups = await db.listCompetitions();
			expect(groups.map((group) => group.organisation?.slug)).toEqual(['imo', 'maa']);
			expect(groups[1].competitions.map((competition) => competition.slug)).toEqual([
				'amc10',
				'amc12'
			]);
			expect(groups.map((group) => group.country)).toEqual([null, 'US']);
		});

		it('counts a shared problem once per competition', async () => {
			const [, maa] = await db.listCompetitions();
			expect(maa.competitions.map((competition) => competition.problemCount)).toEqual([10, 2]);
		});
	});

	describe('facets and stats', () => {
		it('offers only what exists', async () => {
			const facets = await db.listFacets();
			expect(facets.competitions.map((competition) => competition.slug)).toEqual([
				'amc10',
				'amc12',
				'imo'
			]);
			// a topic counts the problems of the topics below it
			expect(facets.topics.map((topic) => [topic.slug, topic.problemCount])).toEqual([
				['algebra', 1],
				['combinatorics', 1],
				['geometry', 1],
				['number-theory', 1],
				['geometry/trigonometry', 1]
			]);
			expect(facets.answerTypes).toEqual(['multiple-choice', 'integer', 'numerical', 'proof']);
			expect(facets.languages).toEqual(['en', 'fr']);
			expect(facets.years).toEqual({ min: 2018, max: 2020 });
			expect(facets.difficulty).toEqual({ min: 1, max: 8 });
		});

		// was: "root" between Ukrainian and Vietnamese
		it('offers no language that nobody could name', async () => {
			const data = testData();
			const problem = data.problems.find(({ id }) => id === idOf('p5'))!;
			problem.statements.push({ language: 'und', source: '$x = 1$', html: '<p>x</p>' });
			const facets = await (await make(data)).listFacets();
			expect(facets.languages).toEqual(['en', 'fr']);
		});

		it('counts honestly', async () => {
			expect(await db.getStats()).toEqual({
				problems: 12,
				contests: 4,
				competitions: 3,
				backend: expect.any(String)
			});
		});

		// was: /rights made a claim about sources that the data did not support; it now prints this table
		it('lists each source once, with the licence of its own work', async () => {
			// 12 visible problems from two sources; p4 is link only, hidden p6 is not counted
			expect(await db.listSources()).toEqual([
				{ name: 'Test Source', url: null, licences: [], problems: 11 },
				{
					name: 'Licensed Archive',
					url: null,
					licences: [{ name: 'MIT', url: 'https://licence.example/mit' }],
					problems: 1
				}
			]);

			const data = testData();
			const licensed = {
				...data.problems[0].provenance,
				sourceName: 'Open Archive',
				licences: [
					{ layer: 'copy', name: 'CC-BY-4.0', url: 'https://licence.example/by/4.0' }
				] satisfies Licence[]
			};
			data.problems[0] = { ...data.problems[0], provenance: licensed };
			data.problems[1] = {
				...data.problems[1],
				// another holder is no other source
				provenance: { ...licensed, rightsHolder: 'Another Holder', displayPolicy: 'link_only' }
			};
			const changed = await make(data);
			const sources = await changed.listSources();
			expect(
				sources.map(({ name, licences, problems }) => [
					name,
					licences.map((licence) => licence.name),
					problems
				])
			).toEqual([
				['Test Source', [], 9],
				['Open Archive', ['CC-BY-4.0'], 2],
				['Licensed Archive', ['MIT'], 1]
			]);
			const stats = await changed.getStats();
			expect(sources.reduce((sum, source) => sum + source.problems, 0)).toBe(stats.problems);
		});

		it('features a problem of each subject that has a fit one, whatever the day', async () => {
			const data = testData();
			const edit = (name: string, changes: Partial<FixtureProblem>) => {
				const at = data.problems.findIndex((problem) => problem.id === idOf(name));
				data.problems[at] = { ...data.problems[at], ...changes };
			};
			const text = (source: string) => [{ language: 'en', source, html: `<p>${source}</p>` }];
			const combinatorial = 'Prove that every tournament of at least three players has a winner.';
			const arithmetic =
				'How many of the primes below one hundred divide the number $2018^{2018}$?';
			edit('p5', { statements: text(combinatorial) });
			edit('p3', { statements: text(arithmetic) });
			// long enough, but one has answers to choose from, of one the kind of answer is not known, and one is not shown
			edit('p1', {
				statements: text('Find the sum of two numbers whose product is the number $12$.')
			});
			edit('p2', {
				statements: text('Find the area of the triangle with sides $13$, $14$ and $15$.'),
				answerType: null,
				answer: null
			});
			edit('p4', {
				...data.problems[2],
				id: idOf('p4'),
				topics: ['geometry'],
				provenance: data.problems[3].provenance
			});
			const fit = await make(data);
			for (const day of ['2026-12-24', '2026-12-25']) {
				const featured = await fit.listFeatured(day);
				expect(ids(featured), day).toEqual(['p5', 'p3']);
				expect(featured[0].statementHtml).toBe(`<p>${combinatorial}</p>`);
			}
			// the texts of the test data are too short for a card
			expect(await db.listFeatured('2026-12-24')).toEqual([]);
		});

		it('survives an empty database', async () => {
			const empty = await make({
				...testData(),
				problems: [],
				appearances: [],
				assets: [],
				aliases: {}
			});
			expect((await empty.searchProblems({})).items).toEqual([]);
			expect(await empty.listCompetitions()).toEqual([]);
			expect((await empty.listFacets()).years).toBeNull();
			expect((await empty.getStats()).problems).toBe(0);
			expect(await empty.listSources()).toEqual([]);
			expect(await empty.listFeatured('2026-12-24')).toEqual([]);
		});
	});

	describe('readAsset', () => {
		it('returns null for unknown figures and for anything that is not a figure name', async () => {
			expect(await db.readAsset('bbbbbbbbbbbbbbbb.svg')).toBeNull();
			expect(await db.readAsset('../vodb.json')).toBeNull();
			expect(await db.readAsset('aaaaaaaaaaaaaaaa.svg/../../x')).toBeNull();
			expect(await db.readAsset('aaaaaaaaaaaaaaaa.png')).toBeNull();
		});
	});
}
