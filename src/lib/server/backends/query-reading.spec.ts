import { describe, expect, it } from 'vitest';
import { parseSearch, serializeSearch } from '../../search-params.ts';
import type { ProblemFilters } from '../../vodb-model.ts';
import { COMPETITIONS, PAPERS, TOPICS } from './names.testdata.ts';
import { createPlaceFinder } from './place-names.ts';
import { createQueryReader, understood, yearsOf } from './query-reading.ts';
import { createTopicNames } from './topic-names.ts';

const findPlaces = createPlaceFinder(
	COMPETITIONS,
	PAPERS,
	TOPICS.map(({ name }) => name)
);
const read = createQueryReader(COMPETITIONS, createTopicNames(TOPICS), findPlaces, yearsOf(PAPERS));

/** The address a search leads to, readable: `usamo geometry` → `competition=usamo topic=geometry`. */
const address = (filters: ProblemFilters) =>
	decodeURIComponent(serializeSearch({ filters }).replaceAll('+', '_')).replaceAll('&', ' ');
const after = (q: string, chosen: ProblemFilters = {}) =>
	address(understood({ ...chosen, q }, read));

/** Of all of its topic but for the statistics. */
const PROBABILITY = [
	'classical',
	'conditional',
	'distributions',
	'expected-value',
	'geometric',
	'random-processes'
]
	.map((part) => `topic=probability-statistics/${part}`)
	.join(' ');

/** What people type, and the search it is taken for. A query that is left alone has only its `q`. */
const QUERIES: Record<string, string> = {
	// a topic between words is one of them; a subject is not, for no problem says it
	'sum of the roots of polynomials with integer coefficients':
		'q=sum_of_the_roots_of_polynomials_with_integer_coefficients',
	'polynomials with integer roots': 'q=integer_roots topic=algebra/polynomials',
	'soap bubble geometry wire frame': 'q=soap_bubble_wire_frame topic=geometry',

	// a contest and a topic
	'usamo geometry': 'competition=usamo topic=geometry',
	'geometry usamo': 'competition=usamo topic=geometry',
	'aime number theory': 'competition=aime topic=number-theory',
	'putnam linear algebra': 'competition=putnam topic=linear-algebra',
	'imo shortlist combinatorics': 'competition=isl topic=combinatorics',
	'isl functional equations': 'competition=isl topic=algebra/functional-equations',
	'USA TST inequalities': 'competition=usa-tst topic=algebra/inequalities',
	'usamo 2010-2015 combinatorics': 'competition=usamo from=2010 to=2015 topic=combinatorics',
	'aime probability 2020': `competition=aime from=2020 to=2020 ${PROBABILITY}`,
	'problems from the USAMO about geometry': 'competition=usamo topic=geometry',
	'amc10 geometry': 'competition=amc10 topic=geometry',
	'hmmt geometry': 'competition=hmmt-feb topic=geometry',
	'sharygin geometry': 'competition=sharygin topic=geometry',
	'jmo & usamo geometry': 'competition=usajmo competition=usamo topic=geometry',

	// a topic
	'cyclic quadrilateral': 'topic=geometry/circles/cyclic-quadrilaterals',
	'Cyclic Quadrilaterals': 'topic=geometry/circles/cyclic-quadrilaterals',
	'functional equation': 'topic=algebra/functional-equations',
	FE: 'topic=algebra/functional-equations',
	inequality: 'topic=algebra/inequalities',
	'am-gm': 'topic=algebra/inequalities/means',
	'AM GM inequality': 'topic=algebra/inequalities/means',
	NT: 'topic=number-theory',
	'number theory problems': 'topic=number-theory',
	'olympiad geometry': 'topic=geometry',
	pigeonhole: 'topic=combinatorics/pigeonhole',
	'pigeonhole principle': 'topic=combinatorics/pigeonhole',
	'power of a point': 'topic=geometry/circles/power-of-a-point',
	'vieta jumping': 'topic=number-theory/diophantine/descent-vieta-jumping',
	"Vieta's formulas": 'topic=algebra/polynomials/roots-vieta',
	vieta: 'topic=algebra/polynomials/roots-vieta',
	"Fermat's Little Theorem": 'topic=number-theory/modular/fermat-euler',
	'chinese remainder theorem': 'topic=number-theory/modular/crt',
	'prime numbers': 'topic=number-theory/divisibility/primes',
	'graph theory': 'topic=combinatorics/graph-theory',
	// was: also the medians and averages of its other part
	probability: PROBABILITY,
	'probability and statistics': 'topic=probability-statistics',
	statistics: 'topic=probability-statistics/statistics',
	'probability combinatorics': 'topic=combinatorics topic=probability-statistics topics=all',
	'what is the probability that two dice sum to 7':
		'q=what_is_the_probability_that_two_dice_sum_to_7',
	'geometric probability': 'topic=probability-statistics/geometric',
	circles: 'topic=geometry/circles',
	'geometry circles': 'topic=geometry/circles',
	trig: 'topic=algebra/trigonometry topic=geometry/triangles/trigonometry',

	// two topics: about both of them
	'number theory polynomials': 'topic=algebra/polynomials topic=number-theory topics=all',
	'combinatorics and number theory': 'topic=combinatorics topic=number-theory topics=all',
	'geometry inequality': 'topic=geometry/inequalities',

	// a topic and words
	'triangle geometry': 'q=triangle topic=geometry',
	'inequality with sum 1': 'q=sum_1 topic=algebra/inequalities',
	'non-cyclic quadrilaterals': 'q=non-cyclic topic=geometry/polygons/quadrilaterals',
	'2015 points geometry': 'q=2015_points topic=geometry',
	'number of divisors of 2020': 'q=number_of_divisors_of_2020',
	'divisors of 2020': 'q=divisors_of_2020',
	'geometry of 2020': 'from=2020 to=2020 topic=geometry',
	'fermat primes': 'q=fermat topic=number-theory/divisibility/primes',
	'euclid geometry': 'q=euclid topic=geometry',

	// difficulty
	'easy combinatorics': 'topic=combinatorics dmax=3',
	'hard inequalities': 'topic=algebra/inequalities dmin=6',
	'medium number theory': 'topic=number-theory dmin=3 dmax=6',
	'easy usamo geometry': 'competition=usamo topic=geometry sort=easiest',
	'hardest putnam problems': 'competition=putnam sort=hardest',
	// was: the easier half of the AIME first
	'easy problems': 'dmax=3 sort=easiest',
	'very easy': 'dmax=2 sort=easiest',
	'hard problems': 'dmin=6',
	beginner: 'dmax=2 sort=easiest',
	'problems for beginners': 'dmax=2 sort=easiest',
	'elementary number theory': 'topic=number-theory dmax=2',
	'beginner amc 8': 'competition=amc8 sort=easiest',
	'elementary symmetric polynomials': 'q=elementary_symmetric_polynomials',
	'easy proof': 'q=easy_proof',

	'very easy geometry': 'topic=geometry dmax=2',
	'very hard inequalities': 'topic=algebra/inequalities dmin=8',
	'very hard putnam': 'competition=putnam sort=hardest',
	'very special numbers': 'q=very_special_numbers',
	'difficulty 5': 'dmin=4.5 dmax=5.5',
	'geometry difficulty 3-4': 'topic=geometry dmin=3 dmax=4',
	'difficulty 3.5 to 4 triangle': 'q=triangle dmin=3.5 dmax=4',
	'difficulty 10': 'dmin=9.5 dmax=10',
	'difficulty 2015': 'q=difficulty_2015',

	'difficulty around 7': 'dmin=6.5 dmax=7.5',
	'geometry difficulty ~7': 'topic=geometry dmin=6.5 dmax=7.5',
	'difficulty 6.5-7.5': 'dmin=6.5 dmax=7.5',
	'usamo difficulty between 6 and 7': 'competition=usamo dmin=6 dmax=7',

	// a contest and its years
	imo: 'competition=imo',
	'International Mathematical Olympiad': 'competition=imo',
	'AIME 2020': 'competition=aime from=2020 to=2020',
	'2020 AIME': 'competition=aime from=2020 to=2020',
	'2018 AMC 10': 'competition=amc10 from=2018 to=2018',
	'imo 1988': 'competition=imo from=1988 to=1988',
	'imo 2010 to 2015': 'competition=imo from=2010 to=2015',
	'imo 2010s': 'competition=imo from=2010 to=2019',
	'geometry 1990s': 'from=1990 to=1999 topic=geometry',
	'2010s': 'from=2010 to=2019',
	'2010-2015': 'from=2010 to=2015',
	// was: looked for as a number in the texts
	2015: 'from=2015 to=2015',
	'problems from 2015': 'from=2015 to=2015',
	'usamo since 2015': 'competition=usamo from=2015',
	'usamo after 2015': 'competition=usamo from=2016',
	'usamo from 2015 on': 'competition=usamo from=2015',
	'usamo 2015 onwards geometry': 'competition=usamo from=2015 topic=geometry',
	'usamo 2015+': 'competition=usamo from=2015',
	'isl geometry from 2015 on difficulty 7':
		'competition=isl from=2015 topic=geometry dmin=6.5 dmax=7.5',
	'usamo before 1990': 'competition=usamo to=1989',
	'imo until 1990': 'competition=imo to=1990',
	'imo after 2010 before 2015': 'competition=imo from=2011 to=2014',
	// of that year, as in "a problem from 2015"
	'usamo from 2015': 'competition=usamo from=2015 to=2015',
	'the day before 1990': 'q=the_day_before_1990',
	// was: "day 2" was looked for in the texts
	'imo 2015 day 2': 'competition=imo from=2015 to=2015',
	'usamo 2015 Day 2 Problem 4': 'q=usamo_2015_Problem_4',
	'usamo day 1 problem 2': 'q=usamo_problem_2',
	'on day 3 of a festival': 'q=on_day_3_of_a_festival',
	'amc 8 1990s': 'competition=ajhsme competition=amc8 from=1990 to=1999',
	'amc 8 1990': 'competition=ajhsme competition=amc8 from=1990 to=1990',
	'amc 8': 'competition=amc8',
	fermat: 'competition=can-fermat',
	'Fermat 2010': 'competition=can-fermat from=2010 to=2010',
	'usamo triangle': 'q=triangle competition=usamo',

	// was: "math" and "contest" were in no name of the AMC 8 or the IMO
	'american math competition 8 2015': 'competition=amc8 from=2015 to=2015',
	'american maths contest 8': 'competition=amc8',
	'International Math Olympiad 1988': 'competition=imo from=1988 to=1988',
	// was: "answer key" was looked for in the texts
	'2015 amc 8 answer key': 'competition=amc8 from=2015 to=2015',
	'2015 amc 8 pdf': 'competition=amc8 from=2015 to=2015',
	'amc 8 2015 paper': 'competition=amc8 from=2015 to=2015',
	'amc 8 2015 with answers': 'competition=amc8 from=2015 to=2015',
	'amc 8 2015 test': 'competition=amc8 from=2015 to=2015',
	'the amc 8 2015 exam': 'competition=amc8 from=2015 to=2015',
	'2015 amc 8 problems and solutions': 'competition=amc8 from=2015 to=2015',
	'amc 10a 2015 answer key': 'q=amc_10a_2015',
	'amc 8 test': 'q=test competition=amc8',
	'amc 8 2015 test scores': 'q=test_scores competition=amc8 from=2015 to=2015',

	// one paper, or one problem of it: a name, which the search knows
	'AIME 2020 I': 'q=AIME_2020_I',
	'2020 AIME I': 'q=2020_AIME_I',
	'2020 AIME II': 'q=2020_AIME_II',
	'amc 10a 2015': 'q=amc_10a_2015',
	'imo 1988 p6': 'q=imo_1988_p6',
	'amc 10 2015 a 12': 'q=amc_10_2015_a_12',
	'isl 2010 n5': 'q=isl_2010_n5',
	// was: looked for "n" in the texts of its year
	'isl 2010 n': 'q=isl_2010_n',
	'isl g': 'q=isl_g',
	'hmmt 2010 geometry': 'q=hmmt_2010_geometry',
	'imo 5': 'q=imo_5',
	'aime 10-15': 'q=aime_10-15',
	'aime 2020 i 10-15': 'q=aime_2020_i_10-15',
	'all usamo problem 6': 'q=usamo_problem_6',
	'problems from the imo 1988 p6': 'q=problems_from_the_imo_1988_p6',
	'all usamo problems': 'competition=usamo',
	'moscow geometry': 'q=moscow_geometry',
	'gdr mo 1966/67': 'q=gdr_mo_1966/67',
	// the number stands anywhere
	'usamo #5 2015': 'q=usamo_#5_2015',
	'problem 5 USAMO (2015)': 'q=problem_5_USAMO_(2015)',
	'usamo b5 2015': 'q=usamo_b5_2015',
	'2015 usamo 5 solution': 'q=2015_usamo_5_solution',
	// of these years no paper has two
	'isl g3 2015-2020': 'q=g3 competition=isl from=2015 to=2020',
	// a paper and a topic
	'amc 10a geometry': 'q=amc_10a topic=geometry',
	'aime i 2020 geometry': 'q=aime_i_2020 topic=geometry',
	'usamo b 2015 geometry': 'competition=usamo from=2015 to=2015 topic=geometry',
	'2015 amc 12b number theory': 'q=2015_amc_12b topic=number-theory',

	// a part of a topic, or a theorem of it, is in the texts by its name
	'nine-point circle': 'q=nine-point_circle',
	'nine point circle': 'q=nine_point_circle',
	'Euler line': 'q=Euler_line',
	"Ceva's theorem": "q=Ceva's_theorem",
	ceva: 'q=ceva',
	'sum of squares': 'q=sum_of_squares',
	'Cauchy functional equation': 'q=Cauchy_functional_equation',
	'Cauchy equation': 'q=Cauchy_equation',
	Zsigmondy: 'q=Zsigmondy',
	'Combinatorial Nullstellensatz': 'q=Combinatorial_Nullstellensatz',
	'Erdős-Mordell inequality': 'q=Erdős-Mordell_inequality',
	'Hall marriage': 'topic=combinatorics/graph-theory/matchings-flows',
	'usamo euler line': 'q=euler_line competition=usamo',
	'cauchy schwarz': 'topic=algebra/inequalities/cauchy-schwarz',

	// words
	circle: 'q=circle',
	'triangle ABC': 'q=triangle_ABC',
	'ordered pairs of integers': 'q=ordered_pairs_of_integers',
	'"functional equation"': 'q="functional_equation"',
	'usamo "cyclic quadrilateral"': 'q="cyclic_quadrilateral" competition=usamo',
	'geometry "usamo': 'q="usamo topic=geometry',
	'\\frac{1}{n} inequality': 'q=\\frac{1}{n}_inequality',
	'let ABC be a triangle and let D be a point on circles':
		'q=let_ABC_be_a_triangle_and_let_D_be_a_point_on_circles',
	'"2015"': 'q="2015"',
	'2015 points': 'q=2015_points',
	// no paper is of this year
	1066: 'q=1066',
	1944: 'q=1944'
};

describe('what a query is taken for', () => {
	it.each(Object.entries(QUERIES))('%s → %s', (query, expected) => {
		expect(after(query)).toBe(expected);
	});

	it('is the same when it is asked again', () => {
		for (const query of Object.keys(QUERIES)) {
			const once = understood({ q: query }, read);
			expect(understood(once, read), query).toBe(once);
			// and it is an address: nothing in it is put in another order or dropped
			const { filters } = parseSearch(new URLSearchParams(serializeSearch({ filters: once })));
			expect(serializeSearch({ filters }), query).toBe(serializeSearch({ filters: once }));
		}
	});
});

describe('a query beside filters', () => {
	it('narrows the topics, and says that all are meant', () => {
		expect(after('inequality', { topics: ['number-theory'] })).toBe(
			'topic=algebra/inequalities topic=number-theory topics=all'
		);
		expect(after('circles', { topics: ['geometry'] })).toBe('topic=geometry/circles');
		// was: about every topic that "trig" may mean at once, which nothing is
		expect(after('trig', { topics: ['combinatorics'] })).toBe(
			'topic=algebra/trigonometry topic=combinatorics topics=all'
		);
	});

	it('takes another contest, year or difficulty in place of the one before', () => {
		expect(
			after('imo 2015', { competitions: ['usamo'], yearFrom: 2000, topics: ['geometry'] })
		).toBe('competition=imo from=2015 to=2015 topic=geometry');
		expect(after('hard', { topics: ['geometry'], difficultyMax: 4 })).toBe('topic=geometry dmin=6');
	});

	// was: "IMO 1988 Problem 6" typed after a search of the AIME 2020 found nothing
	it('takes a paper or problem that is named to the end, whatever contest and years are chosen', () => {
		const aime = { competitions: ['aime'], yearFrom: 2020, yearTo: 2020 };
		expect(after('IMO 1988 Problem 6', aime)).toBe('q=IMO_1988_Problem_6');
		expect(after('AIME 2015 II', aime)).toBe('q=AIME_2015_II');
		expect(after('imo 5', aime)).toBe('q=imo_5');
		expect(after('IMO 1988 Problem 6', { yearFrom: 2000, topics: ['algebra'] })).toBe(
			'q=IMO_1988_Problem_6 topic=algebra'
		);
		// it is of these
		expect(after('AIME 2020 II', aime)).toBe('q=AIME_2020_II competition=aime from=2020 to=2020');
		// "limit" is a word of mathematics, and names no contest beside another
		expect(after('limit 5', aime)).toBe('q=limit_5 competition=aime from=2020 to=2020');
	});

	it('keeps the other filters, and no order that needs words', () => {
		expect(after('geometry', { answerTypes: ['proof'], language: 'en', sort: 'newest' })).toBe(
			'topic=geometry answer=proof lang=en sort=newest'
		);
		expect(after('usamo', { sort: 'relevance' })).toBe('competition=usamo');
	});
});
