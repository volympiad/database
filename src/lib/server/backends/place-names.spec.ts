import { describe, expect, it } from 'vitest';
import { createPlaceFinder, namesPlace, PLACE_STEP, type CompetitionName } from './place-names.ts';
import { namesInCompetition, type NamedPaper } from './paper-names.ts';

const always = (...names: string[]): CompetitionName[] =>
	names.map((name) => ({ name, yearFrom: null, yearTo: null }));

const COMPETITIONS = [
	{ slug: 'amc8', names: always('AMC 8') },
	{ slug: 'amc10', names: always('AMC 10', 'American Mathematics Competition 10') },
	{ slug: 'aime', names: always('AIME') },
	{ slug: 'imo', names: always('IMO', 'International Mathematical Olympiad') },
	{ slug: 'isl', names: always('ISL', 'IMO Shortlist') },
	{ slug: 'fra-tst', names: always('France TST', 'France IMO team selection') },
	{ slug: 'balkan-mo', names: always('Balkan MO', 'BMO') },
	{ slug: 'balkan-mo-sl', names: always('Balkan MO Shortlist') },
	{ slug: 'rus-mo', names: always('All-Russian MO') },
	{ slug: 'komal', names: always('KöMaL') },
	{ slug: 'gbr-bmo', names: always('British MO', 'British Mathematical Olympiad', 'BMO') },
	{ slug: 'pol-mo', names: always('Polish MO', 'Polish Mathematical Olympiad') },
	{ slug: 'pol-omj', names: always('Polish Junior MO') },
	{ slug: 'apmc', names: always('Austrian-Polish Competition') },
	{ slug: 'pol-tst', names: always('Poland TST') },
	{ slug: 'kurschak', names: always('Kürschák') },
	{ slug: 'primer', names: always('Olimpiada de Primer Nivel') },
	{ slug: 'bmc', names: always('Berkeley Math Circle') },
	{ slug: 'golden', names: always('Golden Number Tournament') },
	{ slug: 'logic', names: always('Logic') },
	{ slug: 'ajhsme', names: [...always('AJHSME'), { name: 'AMC8', yearFrom: 1985, yearTo: 1998 }] }
];

const paper = (competition: string, year: number, rest = '', ...others: string[]): NamedPaper => ({
	slug: [competition, year, ...rest.toLowerCase().split(' ')].filter(Boolean).join('-'),
	competition,
	year,
	names: [`${year} ${rest}`, ...others]
});

const PAPERS = [
	paper('imo', 1988),
	paper('imo', 2015),
	paper('amc8', 2018),
	paper('amc10', 2018, 'A'),
	paper('amc10', 2018, 'B'),
	paper('amc10', 2021, 'A'),
	paper('amc10', 2021, 'Fall A'),
	paper('aime', 2012, 'I'),
	paper('aime', 2012, 'II'),
	paper('imo', 2022),
	paper('isl', 2010),
	paper('isl', 2022),
	paper('fra-tst', 2022, 'Test 2'),
	paper('fra-tst', 2023),
	paper('balkan-mo', 2015),
	paper('balkan-mo-sl', 2012),
	paper('rus-mo', 2007, 'Final stage Grade 11'),
	paper('komal', 2016),
	paper('gbr-bmo', 2015, 'Round 1'),
	paper('pol-mo', 2003, 'Final'),
	paper('pol-omj', 2003, 'Final'),
	paper('apmc', 2003),
	paper('pol-tst', 2003),
	paper('bmc', 2021, 'Contest 1'),
	paper('ajhsme', 1990),
	paper('ajhsme', 1999, '', '1998/99')
];

const find = createPlaceFinder(COMPETITIONS, PAPERS, ['Circles', 'Number theory', 'Logic']);
/** The places as `slug` or `slug#label`. */
const meant = (query: string) =>
	find(query).places.map(({ slug, label }) => (label === null ? slug : `${slug}#${label}`));

describe('createPlaceFinder', () => {
	it('finds a paper by every usual spelling of its name', () => {
		for (const query of ['AMC 10 2018 A', '2018 AMC 10A', 'AMC10A 2018', 'amc10-2018-a']) {
			expect(meant(query)[0], query).toBe('amc10-2018-a');
		}
		expect(meant('American Mathematics Competition 10 2018 b')).toEqual(['amc10-2018-b']);
		expect(meant('british mathematical olympiad 2015')).toEqual(['gbr-bmo-2015-round-1']);
	});

	it('reads what is left at the end as the number of a problem', () => {
		for (const [query, problem] of [
			['2018 AMC 10A Problem 8', 'amc10-2018-a#8'],
			['AMC 10 2018 A #10', 'amc10-2018-a#10'],
			['ISL 2010 N5', 'isl-2010#n5'],
			['ISL 2010 n 5', 'isl-2010#n5'],
			['IMO 2022 prob 6', 'imo-2022#6']
		]) {
			expect(meant(query)[0], query).toBe(problem);
		}
		expect(meant('IMO 2021')).toEqual([]); // a year is no number of a problem
	});

	// was: "imo 1988 p6" found nothing
	it('reads "p6" as the P6 of the paper, and as its problem 6', () => {
		expect(meant('IMO 2022 p6').slice(0, 2)).toEqual(['imo-2022#p6', 'imo-2022#6']);
		expect(meant('IMO 2022 p 6').slice(0, 2)).toEqual(['imo-2022#p6', 'imo-2022#6']);
		// no other letter stands for the word
		expect(meant('ISL 2010 N5')).toEqual(['isl-2010#n5']);
	});

	// was: "putnam b6 1985" found the word of no problem
	it('reads a number anywhere as that of a problem', () => {
		for (const [query, problem] of [
			['imo 6 1988', 'imo-1988#6'],
			['6 imo 1988', 'imo-1988#6'],
			['isl g1 2010', 'isl-2010#g1'],
			['G1 ISL 2010', 'isl-2010#g1'],
			['AMC 10 #25 2018 A', 'amc10-2018-a#25'],
			['AMC 10A 25 2018', 'amc10-2018-a#25'],
			['problem 5 IMO (2022)', 'imo-2022#5'],
			['Problem 5 of the IMO 2022', 'imo-2022#5'],
			['problem no. 5 from imo 2022', 'imo-2022#5'],
			['imo 2022 number 5', 'imo-2022#5'],
			['imo 2022 q5', 'imo-2022#5'],
			['2022 IMO 5 solution', 'imo-2022#5'],
			['IMO 1988/6', 'imo-1988#6'],
			['imo #10 2022', 'imo-2022#10'],
			['p6 imo 1988', 'imo-1988#p6']
		]) {
			expect(meant(query)[0], query).toBe(problem);
			expect(namesPlace(find(query)), query).toBe(true);
		}
	});

	// was: "algebra" and "3" were looked for apart, and nothing has both
	it('takes a subject and a number for the number of a shortlist, and of no other contest', () => {
		for (const query of [
			'ISL 2010 algebra 3',
			'algebra 3 isl 2010',
			'imo shortlist 2010 algebra #3'
		]) {
			expect(meant(query), query).toEqual(['isl-2010#a3']);
		}
		expect(meant('ISL number theory 5')).toEqual(['isl#n5']);
		expect(meant('IMO 2022 geometry 3')).toEqual([]);
		expect(meant('ISL geometry 2010')).toEqual([]);
	});

	// was: a word to look for, or passed over
	it('takes the letter of a subject for that section of a shortlist, from its first problem on', () => {
		for (const query of ['ISL 2022 G', 'imo shortlist 2022 g', 'g isl 2022']) {
			expect(meant(query).slice(0, 3), query).toEqual([
				'isl-2022#g1',
				'isl-2022#g2',
				'isl-2022#g3'
			]);
		}
		expect(meant('ISL N')[0]).toBe('isl#n1');
		expect(meant('isl 22 g')).toContain('isl-2022#g1');
		// the "MO" is left out as often
		expect(meant('Balkan shortlist 2012 C')[0]).toBe('balkan-mo-sl-2012#c1');
		expect(meant('ISL 2022 N5')).toEqual(['isl-2022#n5']);
		expect(meant('IMO 2022 G')).toEqual([]);
	});
	// was: nothing, for a title of a journal that counts on
	it('takes a number of four digits behind its letter, and no year', () => {
		for (const query of ['KöMaL 2016 B.4834', 'komal b4834 2016', 'KöMaL 2016 B 4834']) {
			expect(meant(query)[0], query).toBe('komal-2016#b4834');
		}
		expect(meant('KöMaL 2016 C.1850')[0]).toBe('komal-2016#c1850');
		expect(meant('amc 10 a 2018')).toEqual(['amc10-2018-a']);
	});
	it('takes a problem of a grade for the number with the grade before it, unless there is one without', () => {
		expect(meant('All-Russian 2007 grade 11 problem 8')).toEqual([
			'rus-mo-2007-final-stage-grade-11#8',
			'rus-mo-2007-final-stage-grade-11#118'
		]);
	});
	it('takes a number that is marked for nothing else', () => {
		expect(meant('AMC 10 2018 #10').every((place) => place.endsWith('#10'))).toBe(true);
		expect(meant('problems imo 2022')[0]).toBe('imo-2022');
	});

	it('takes two digits for a year, up to 30 only where they can be no problem', () => {
		expect(meant('imo88 6')[0]).toBe('imo-1988#6');
		expect(meant('imo 88')[0]).toBe('imo-1988');
		expect(meant("imo '15")[0]).toBe('imo-2015');
		expect(meant('imo 15 3')[0]).toBe('imo-2015#3');
		expect(meant('imo 15')).not.toContain('imo-2015');
		// no contest is said to its end
		expect(meant('amc 10 18')).not.toContain('amc10-2018-a');
	});

	// was: "ISL G3" with years beside it looked for the word "g3"
	it('takes a number alone for a problem of the contests chosen beside it', () => {
		const beside = (query: string, ...chosen: string[]) =>
			find(query, chosen).places.map(({ slug, label }) => `${slug}#${label}`);
		expect(beside('g3', 'isl')).toEqual(['isl#g3']);
		expect(beside('problem 6', 'imo', 'isl')).toEqual(['imo#6', 'isl#6']);
		expect(beside('2022 g3', 'isl')).toEqual(['isl-2022#g3']);
		expect(beside('g3')).toEqual([]);
		expect(beside('triangle', 'isl')).toEqual([]);
		expect(namesPlace(find('7', ['imo']))).toBe(true);
		expect(namesPlace(find('100', ['imo']))).toBe(false); // may be a word of a text
		// the contest that is named goes before
		expect(beside('imo 6', 'isl')[0]).toBe('imo#6');
	});

	it('takes a number that is in a name for the name first', () => {
		expect(meant('2018 AMC 10')).toEqual([
			'amc10-2018-a',
			'amc10-2018-b',
			// number 10 of the AMC papers of 2018, last
			'amc8-2018#10',
			'amc10-2018-a#10',
			'amc10-2018-b#10'
		]);
	});

	// was: the problems of the test for the IMO came after them
	it('takes it for the number of a problem, and not of a test of a much longer name', () => {
		expect(meant('IMO 2022 2')).toEqual(['imo-2022#2', 'isl-2022#2']);
		expect(meant('IMO 2022 test 2')[0]).toBe('fra-tst-2022-test-2');
	});

	it('puts the competition that was asked for before those whose names say more', () => {
		expect(meant('IMO 2022')).toEqual(['imo-2022', 'isl-2022', 'fra-tst-2022-test-2']);
		expect(meant('IMO')).toEqual(['imo', 'isl', 'fra-tst']);
	});

	it('gives every competition a shared name stands for', () => {
		expect(meant('BMO 2015')).toEqual(['balkan-mo-2015', 'gbr-bmo-2015-round-1']);
	});

	// was: "Poland 2003 2" was of the Poland TST alone, for the contest is called the Polish MO
	it('takes a country and its people for one, and its olympiad before its other contests', () => {
		expect(meant('Poland 2003 2')).toEqual([
			'pol-mo-2003-final#2',
			'pol-tst-2003#2',
			'pol-omj-2003-final#2',
			'apmc-2003#2'
		]);
		expect(meant('polish tst 2003')).toEqual(['pol-tst-2003']);
		for (const query of ['poland mo 2003 2', 'Polish Math Olympiad 2003 2']) {
			expect(meant(query)[0], query).toBe('pol-mo-2003-final#2');
		}
	});

	// was: nothing
	it('takes "AIME 2" for the AIME II, but a single number for a problem first', () => {
		for (const query of ['AIME2 2012 14', '2012 AIME 2 #14', 'aime ii 2012 14']) {
			expect(meant(query), query).toEqual(['aime-2012-ii#14']);
		}
		expect(meant('aime 2012 2')).toEqual(['aime-2012-i#2', 'aime-2012-ii#2', 'aime-2012-ii']);
	});

	// was: "spring" was looked for in the texts
	it('knows the spring only from the fall', () => {
		expect(meant('AMC 10 2021 spring A 25')[0]).toBe('amc10-2021-a#25');
		expect(meant('AMC 10 2021 fall A 25')[0]).toBe('amc10-2021-fall-a#25');
		expect(meant('AMC 10 2021 spring')).toEqual(['amc10-2021-a']);
		expect(meant('AMC 10 2018 spring A')).toEqual([]);
	});

	it('forgives accents', () => {
		expect(meant('Kurschak')).toEqual(['kurschak']);
	});

	it('takes a name with years only for the papers of those years', () => {
		expect(meant('AMC8 1990')).toEqual(['ajhsme-1990']);
		expect(meant('AMC8 1999')).toEqual([]);
	});

	it('finds an edition by the year it is filed under and by its season', () => {
		expect(meant('AJHSME 1999')).toEqual(['ajhsme-1999']);
		expect(meant('AJHSME 1998/99')[0]).toBe('ajhsme-1999');
	});

	// was: "circle" began with every problem of the Berkeley Math Circle
	it('puts a place below the matches of words when only words of mathematics name a part of it', () => {
		const isBelowWords = (query: string) => find(query).places.map((place) => place.relevance <= 0);
		for (const query of ['circle', 'number', 'circle 2021']) {
			expect(isBelowWords(query), query).toEqual([true]);
		}
		// "logic" is the whole name
		for (const query of ['math circle', 'Berkeley circle 2021', 'golden number', 'logic']) {
			expect(isBelowWords(query), query).toEqual([false]);
		}
	});

	it('means no place when a word is in no name, or only the beginning of one', () => {
		expect(meant('IMO 2022 triangle')).toEqual([]);
		expect(meant('prime')).toEqual([]);
		expect(meant('IMO Balkan')).toEqual([]); // the words of two names
		expect(meant('')).toEqual([]);
		expect(meant('2018')).toEqual([]); // of some paper, but of which competition?
	});
});

it('leaves room between two places for the problems of a paper', () => {
	const order = find('2018 AMC 10').places.map(({ relevance }) => relevance);
	expect(order.length).toBeGreaterThan(1);
	for (const [index, relevance] of order.slice(1).entries()) {
		expect(order[index] - relevance).toBeGreaterThanOrEqual(PLACE_STEP);
	}
	expect(order.at(-1)! - PLACE_STEP).toBeGreaterThan(0);
});

describe('namesInCompetition', () => {
	it('are the season, the one year people say for it, and the end of the slug', () => {
		expect(namesInCompetition('2026/27 Spring Junior', 2027, '-2027-spring-junior')).toEqual([
			'2026/27 Spring Junior',
			'2027 Spring Junior',
			'-2027-spring-junior'
		]);
		expect(namesInCompetition('2026/27', 2027, '-2027')).toContain('2027');
		expect(namesInCompetition('2021 Fall A', 2021, '-2021-fall-a')).toEqual([
			'2021 Fall A',
			'-2021-fall-a'
		]);
	});

	// was: "fall 2027" was the fall of 2026, whose season ends in 2027
	it('name the round of a fall by the year in which the season begins', () => {
		const papers = [2027, 2028].map((year) => ({
			slug: `tot-${year}-fall-junior-a`,
			competition: 'tot',
			year,
			names: namesInCompetition(
				`${year - 1}/${year % 100} Fall Junior A-Level`,
				year,
				`-${year}-fall-junior-a`
			)
		}));
		const towns = { slug: 'tot', names: always('Tournament of Towns') };
		const find = createPlaceFinder([towns], papers, []);
		for (const [said, slugs] of Object.entries({
			'fall 2027': ['tot-2028-fall-junior-a'],
			'fall 2027 junior a': ['tot-2028-fall-junior-a'],
			'2026/27 fall junior': ['tot-2027-fall-junior-a'],
			// no season is named by "2027" to the end, and both are near
			'2027 junior': ['tot-2027-fall-junior-a', 'tot-2028-fall-junior-a']
		})) {
			const found = find(`tournament of towns ${said}`).places.map(({ slug }) => slug);
			expect([...new Set(found)], said).toEqual(slugs);
		}
	});
});
