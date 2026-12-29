/**
 * What people call a topic when they search for it: its title, and the shorter and other names
 * below. Pure.
 *
 * One word is taken for a topic only as it is written here or in the title. "Circles" is the topic;
 * a "circle" is something in the text of a problem, and is looked for there. In a name of several
 * words nobody is held to the number: "cyclic quadrilateral" is "Cyclic quadrilaterals".
 */
import { nameWords } from '../../name-words.ts';
import type { TopicFacet } from '../../vodb-model.ts';

/**
 * Other names by the slug of the topic, with commas between. A slug the database does not hold is
 * passed over. A name that stands at two topics means either.
 */
const OTHER_NAMES: Record<string, string> = {
	arithmetic: 'arithmetic, prealgebra, pre-algebra',
	'arithmetic/exponents-radicals': 'exponents, radicals, square roots',
	'arithmetic/fractions-decimals': 'fractions, decimals, repeating decimals',
	'arithmetic/measurement': 'units, unit conversion, clock problems',
	'arithmetic/percent-ratio': 'percentages, percents, ratios, proportions',
	'arithmetic/rates': 'rates, rate problems, work rates',

	algebra: 'alg',
	'algebra/equations': 'equations, systems of equations',
	'algebra/equations/linear': 'linear equations, linear systems',
	'algebra/equations/quadratic': 'quadratics, quadratic equations, quadratic functions',
	'algebra/exponentials-logarithms': 'logarithms, logs, exponentials, exponential functions',
	'algebra/floor-functions': 'floor function, fractional part',
	'algebra/functional-equations': 'fe, fes, funceq',
	'algebra/functions': 'functions',
	'algebra/inequalities': 'inequality, ineq, ineqs, algebraic inequalities',
	'algebra/inequalities/cauchy-schwarz': 'cauchy, cauchy schwarz, cauchy schwarz inequality',
	'algebra/inequalities/convexity':
		'convexity, jensen, jensen’s inequality, convex functions, smoothing',
	'algebra/inequalities/means': 'am-gm, amgm, am-gm inequality, qm-am-gm-hm, power means',
	'algebra/inequalities/optimization': 'optimization, maximum and minimum, maxima and minima',
	'algebra/inequalities/symmetric-methods':
		'sos, schur, schur’s inequality, muirhead, muirhead’s inequality',
	'algebra/manipulation': 'algebraic manipulation, algebraic identities, identities',
	'algebra/polynomials': 'polynomial, polys',
	'algebra/polynomials/division-factorization': 'irreducibility, polynomial division',
	'algebra/polynomials/interpolation': 'interpolation, lagrange interpolation, finite differences',
	'algebra/polynomials/roots-of-unity': 'roots of unity filter',
	'algebra/polynomials/roots-vieta':
		'vieta, vieta’s formulas, vieta’s, viete, roots of polynomials, polynomial roots',
	'algebra/sequences-series': 'sequences, series',
	'algebra/sequences-series/arithmetic-geometric':
		'arithmetic sequences, geometric sequences, arithmetic progressions, geometric progressions, arithmetic series, geometric series',
	'algebra/sequences-series/recurrences': 'recurrences, recurrence, recursion, recursive sequences',
	'algebra/sequences-series/sums-products':
		'telescoping, telescoping sums, telescoping series, summation',
	'algebra/trigonometry':
		'trigonometry, trig, trigonometric functions, trigonometric identities, trig identities, trigonometric equations',

	'abstract-algebra/groups': 'groups, group theory, finite groups',
	'abstract-algebra/rings-fields': 'rings, ring theory, field theory, finite fields',

	'calculus-analysis': 'calculus, analysis',
	'calculus-analysis/differential-equations': 'odes',
	'calculus-analysis/differentiation': 'derivatives, differentiation',
	'calculus-analysis/integration': 'integrals',
	'calculus-analysis/limits-continuity': 'limits, continuity, continuous functions',
	'calculus-analysis/multivariable': 'multivariable calculus, vector calculus',
	'calculus-analysis/series': 'power series, infinite series, taylor series, convergence',

	combinatorics: 'combinatorial, combi, combo, discrete math, discrete mathematics',
	'combinatorics/advanced-methods': 'probabilistic method, linear algebra method',
	'combinatorics/algorithms-processes': 'algorithms',
	'combinatorics/coloring': 'coloring, colorings, colouring, colourings',
	'combinatorics/combinatorial-geometry': 'combi geo, combo geo',
	'combinatorics/combinatorial-geometry/tilings': 'tilings, tiling, dissections',
	'combinatorics/counting': 'enumeration, enumerative combinatorics',
	'combinatorics/counting/basic':
		'permutations, combinations, permutations and combinations, casework',
	'combinatorics/counting/binomial':
		'binomials, binomial coefficients, binomial theorem, combinatorial identities',
	'combinatorics/counting/distributions': 'stars and bars, balls and urns, balls and bins',
	'combinatorics/counting/double-counting': 'double counting, double count',
	'combinatorics/counting/generating-functions': 'gfs, generating function',
	'combinatorics/counting/inclusion-exclusion':
		'inclusion and exclusion, principle of inclusion and exclusion, principle of inclusion-exclusion',
	'combinatorics/counting/recursion-bijection': 'bijections, lattice paths',
	'combinatorics/counting/symmetry': 'burnside, burnside’s lemma, polya counting',
	'combinatorics/extremal': 'extremal, extremal principle, extremal combinatorics',
	'combinatorics/games': 'games, game theory, winning strategies',
	'combinatorics/graph-theory': 'graphs',
	'combinatorics/graph-theory/directed-tournaments': 'tournament graphs, directed graphs',
	'combinatorics/graph-theory/extremal-ramsey':
		'ramsey, ramsey theory, ramsey’s theorem, extremal graph theory',
	'combinatorics/graph-theory/matchings-flows':
		'matchings, bipartite graphs, hall’s theorem, hall’s marriage theorem, hall’s marriage, marriage theorem',
	'combinatorics/graph-theory/planar-coloring': 'planar graphs, graph coloring, graph colouring',
	'combinatorics/grids-boards': 'grids, boards',
	'combinatorics/induction-constructions': 'induction, mathematical induction',
	'combinatorics/invariants': 'invariant, invariants, monovariant, monovariants',
	'combinatorics/pigeonhole': 'pigeonhole, pigeonholes, php, dirichlet’s principle, box principle',
	'combinatorics/sets': 'sets, set theory',

	geometry: 'geo, geom, plane geometry, euclidean geometry',
	'geometry/analytic': 'analytic geometry',
	'geometry/analytic/complex-barycentric':
		'barycentric, barycentrics, bary, barycentric coordinates, complex bash, complex coordinates',
	'geometry/analytic/conics': 'conics',
	'geometry/analytic/coordinates':
		'coordinates, coordinate bash, coord bash, cartesian coordinates',
	'geometry/angle-chasing': 'angle chase',
	'geometry/area-perimeter': 'areas, perimeters',
	'geometry/circles/arcs-chords': 'inscribed angles, arcs, chords',
	'geometry/circles/cyclic-quadrilaterals': 'cyclic quads, concyclic points, concyclic',
	'geometry/circles/power-of-a-point':
		'power of a point, power of point, radical axis, radical axes, radical center',
	'geometry/circles/tangents': 'tangents, tangent lines, tangent circles, common tangents',
	'geometry/concurrency-collinearity':
		'concurrency, collinearity, concurrent lines, collinear points',
	'geometry/configurations/isogonal-symmedian': 'symmedian, symmedians, isogonal conjugates',
	'geometry/configurations/miquel': 'miquel, miquel’s theorem, complete quadrilaterals',
	'geometry/constructions-loci':
		'loci, locus, ruler and compass, straightedge and compass, compass and straightedge',
	'geometry/inequalities': 'geometric inequalities, geometry inequalities',
	'geometry/length-ratio': 'mass points, length chasing, length bash',
	'geometry/polygons': 'polygons',
	'geometry/polygons/regular': 'regular polygons',
	'geometry/projective':
		'projective, cross ratio, harmonic bundles, harmonic division, poles and polars',
	'geometry/solid': '3d geometry, three-dimensional geometry, stereometry',
	'geometry/solid/polyhedra-spheres': 'polyhedra',
	'geometry/solid/volume-surface': 'volume, volumes, surface area',
	'geometry/transformations/homothety': 'homothety, homotheties, spiral similarity',
	'geometry/transformations/isometries': 'isometries, reflections, rotations, translations',
	'geometry/triangles/centers': 'triangle centers, triangle centres',
	'geometry/triangles/cevians': 'cevians, angle bisectors, medians',
	'geometry/triangles/congruence-similarity': 'similar triangles, congruent triangles, similarity',
	'geometry/triangles/right-triangles': 'right triangles, pythagoras, pythagorean theorem',
	'geometry/triangles/trigonometry':
		'trigonometry, trig, triangle trigonometry, law of sines, law of cosines, trig bash',

	'linear-algebra/determinants': 'determinant, determinants',
	'linear-algebra/eigenvalues': 'eigenvalue, eigenvalues, eigenvectors, diagonalization',
	'linear-algebra/matrices': 'matrix, matrices',
	'linear-algebra/quadratic-forms': 'quadratic forms, inner products',
	'linear-algebra/vector-spaces': 'vector spaces, linear maps, linear transformations',

	'logic-puzzles': 'logic, puzzles, logic puzzles',
	'logic-puzzles/logic': 'knights and knaves',

	'number-theory': 'nt, num theory, number theoretic',
	'number-theory/additive-combinatorial': 'additive combinatorics, additive number theory',
	'number-theory/digits-bases': 'digits, bases, number bases',
	'number-theory/diophantine': 'diophantine, diophantines',
	'number-theory/diophantine/descent-vieta-jumping': 'vieta jumping, infinite descent',
	'number-theory/diophantine/pell-quadratic': 'pell, pell’s equation',
	'number-theory/divisibility': 'divisibility',
	'number-theory/divisibility/divisors': 'divisors, divisibility rules',
	'number-theory/divisibility/factoring-techniques': 'sfft, simon’s favorite factoring trick',
	'number-theory/divisibility/gcd-lcm':
		'gcd, lcm, gcd and lcm, greatest common divisor, least common multiple, euclidean algorithm',
	'number-theory/divisibility/primes': 'primes, prime numbers, prime factorization',
	'number-theory/integers-parity': 'parity',
	'number-theory/modular': 'mods, modular',
	'number-theory/modular/congruences': 'congruences, residues',
	'number-theory/modular/crt': 'crt',
	'number-theory/modular/fermat-euler':
		'fermat’s little theorem, euler’s theorem, wilson’s theorem, wilson',
	'number-theory/modular/orders-primitive-roots': 'primitive roots, orders',
	'number-theory/modular/quadratic-residues': 'quadratic reciprocity, legendre symbol',
	'number-theory/rational-irrational': 'irrational numbers, irrationality, rational numbers',
	'number-theory/valuations':
		'lte, lifting the exponent, lifting the exponent lemma, p-adic valuation, p-adic',

	'probability-statistics': 'probability, prob',
	'probability-statistics/conditional': 'conditional probability, bayes, bayes’ theorem',
	'probability-statistics/distributions': 'random variables, distributions',
	'probability-statistics/expected-value': 'expectation, linearity of expectation',
	'probability-statistics/random-processes': 'random walks, markov chains',
	'probability-statistics/statistics': 'statistics, averages, mean median and mode'
};

/**
 * What a topic holds beside much else, or a theorem that some of its problems are solved with. A query with such a name
 * looks for its words, which the texts have, and the topic is offered.
 */
const PARTS: Record<string, string> = {
	'algebra/equations/radical-absolute':
		'absolute value, absolute value equations, radical equations',
	'algebra/functional-equations/real':
		'cauchy’s functional equation, cauchy functional equation, cauchy’s equation',
	'algebra/inequalities/cauchy-schwarz':
		'titu, titu’s lemma, holder, holder’s inequality, rearrangement, rearrangement inequality, nesbitt, nesbitt’s inequality, chebyshev’s inequality',
	'algebra/inequalities/convexity': 'karamata, karamata’s inequality',
	'algebra/polynomials/division-factorization':
		'irreducible polynomials, remainder theorem, eisenstein, eisenstein’s criterion',
	'algebra/polynomials/symmetric':
		'newton’s sums, newton sums, newton’s identities, elementary symmetric polynomials',
	'combinatorics/advanced-methods': 'nullstellensatz, combinatorial nullstellensatz',
	'combinatorics/combinatorial-geometry/lattice': 'pick’s theorem',
	'combinatorics/combinatorial-geometry/points-lines':
		'sylvester-gallai, sylvester-gallai theorem, helly, helly’s theorem',
	'combinatorics/counting/binomial':
		'pascal’s triangle, hockey stick, hockey stick identity, vandermonde’s identity',
	'combinatorics/counting/inclusion-exclusion': 'derangements',
	'combinatorics/counting/recursion-bijection': 'catalan, catalan numbers',
	'combinatorics/games': 'nim',
	'combinatorics/graph-theory/extremal-ramsey': 'turan, turan’s theorem',
	'combinatorics/grids-boards': 'chessboards',
	'combinatorics/sets': 'sperner, sperner’s theorem, dilworth, dilworth’s theorem',
	'geometry/analytic/conics': 'ellipses, parabolas, hyperbolas',
	'geometry/analytic/coordinates': 'shoelace, shoelace formula',
	'geometry/area-perimeter': 'heron, heron’s formula',
	'geometry/circles/cyclic-quadrilaterals': 'ptolemy, ptolemy’s theorem, brahmagupta’s formula',
	'geometry/concurrency-collinearity': 'ceva, ceva’s theorem, menelaus, menelaus’ theorem',
	'geometry/configurations/classical-points':
		'simson, simson lines, apollonius circles, apollonian circles, brocard, brocard points, napoleon’s theorem, morley, morley’s theorem',
	'geometry/inequalities': 'triangle inequality, erdős-mordell, erdős-mordell inequality',
	'geometry/polygons/quadrilaterals': 'trapezoids, parallelograms, rhombuses',
	'geometry/projective':
		'pascal’s theorem, brianchon, brianchon’s theorem, desargues, desargues’ theorem, pappus, pappus’ theorem, butterfly theorem',
	'geometry/solid/polyhedra-spheres': 'tetrahedra, tetrahedrons, spheres',
	'geometry/triangles/centers': 'euler line, nine-point circle, euler’s line, nine-point center',
	'geometry/triangles/cevians': 'angle bisector theorem, stewart’s theorem',
	'number-theory/arithmetic-functions':
		'multiplicative functions, totient function, totient, euler’s totient function',
	'number-theory/digits-bases': 'sum of digits, digit sums',
	'number-theory/diophantine/linear':
		'chicken mcnugget, chicken mcnugget theorem, frobenius coin problem',
	'number-theory/diophantine/pell-quadratic':
		'pythagorean triples, sums of squares, sum of two squares',
	'number-theory/divisibility/factoring-techniques': 'sophie germain, sophie germain identity',
	'number-theory/divisibility/gcd-lcm': 'bezout, bezout’s identity',
	'number-theory/integers-parity': 'perfect squares, perfect powers',
	'number-theory/modular/orders-primitive-roots': 'zsigmondy, zsigmondy’s theorem',
	'number-theory/valuations': 'legendre’s formula'
};

/** A name of all of a topic but one part: "probability" is not about medians, "probability and statistics" is. */
const LEAVES_OUT = new Map([
	['probability', 'probability-statistics/statistics'],
	['prob', 'probability-statistics/statistics']
]);

/** The topics below this one but for `part`, by the slugs of all; the topic itself where it has none. */
function withoutPart(topic: TopicFacet, part: string, topics: TopicFacet[]): TopicFacet[] {
	const others = topics.filter(
		({ slug }) => slug.startsWith(`${topic.slug}/`) && !slug.startsWith(part)
	);
	return others.length > 0 ? others : [topic];
}

/** One topic for these, of which there is one at least: that which they are all parts of, else the first. */
export function asOneTopic(slugs: readonly string[]): string {
	const first = slugs[0]!;
	const above = first.replace(/\/.*/, '');
	return slugs.length > 1 && slugs.every((slug) => slug.startsWith(`${above}/`)) ? above : first;
}

/** The words of a query or a name; of "Vieta's" the word without its ending. */
export const plainWords = (text: string): string[] =>
	nameWords(text.replace(/['’]s?(?!\p{L})/gu, ''));

/**
 * A word without the ending of its plural: "inequalities" and "inequality" are one. What it makes of
 * "axis" is no word, but the same for a query and a name.
 */
const singular = (word: string): string => word.replace(/ies$/, 'y').replace(/s$/, '');

/** Under which a name is kept: one word as it is, several without their plurals. */
const keyOf = (words: string[]): string =>
	words.length === 1 ? words[0] : words.map(singular).join(' ');

export interface TopicNames {
	/** The topics a run of words names; none when it names nothing. */
	named(words: string[]): TopicFacet[];
	/** The topic that has something of this name among other things. */
	within(words: string[]): TopicFacet | undefined;
	/** The most words a name has. */
	longest: number;
	/** The topic that a query, all of it, names but for its plural: "circle" is near "Circles". */
	near(words: string[]): TopicFacet | undefined;
	/** Every topic with all of its names, the title first, and those of its parts. */
	all: { topic: TopicFacet; names: string[][]; parts: string[][] }[];
}

export function createTopicNames(topics: TopicFacet[]): TopicNames {
	const byName = new Map<string, TopicFacet[]>();
	const byPart = new Map<string, TopicFacet>();
	const byTitle = new Map<string, TopicFacet>();
	const all = topics.map((topic) => {
		const others = OTHER_NAMES[topic.slug]?.split(',') ?? [];
		const names = [topic.name, ...others].map(plainWords);
		for (const key of new Set(names.map(keyOf))) {
			byName.set(key, [...(byName.get(key) ?? []), topic]);
		}
		const parts = PARTS[topic.slug]?.split(',').map(plainWords) ?? [];
		for (const words of parts) byPart.set(keyOf(words), topic);
		const title = names[0].map(singular).join(' ');
		if (!byTitle.has(title)) byTitle.set(title, topic);
		return { topic, names, parts };
	});
	return {
		named(words) {
			const key = keyOf(words);
			const found = byName.get(key) ?? [];
			const part = LEAVES_OUT.get(key);
			return part ? found.flatMap((topic) => withoutPart(topic, part, topics)) : found;
		},
		within: (words) => byPart.get(keyOf(words)),
		near: (words) => byTitle.get(words.map(singular).join(' ')),
		longest: Math.max(
			0,
			...all.flatMap(({ names, parts }) => [...names, ...parts].map((words) => words.length))
		),
		all
	};
}
