/**
 * The names the search is tested with: every topic of the library, and the contests, with the names
 * they have there, whose names are the most used or the hardest to tell apart.
 */
import type { TopicFacet } from '../../vodb-model.ts';
import type { NamedPaper } from './paper-names.ts';
import type { CompetitionName, NamedCompetition } from './place-names.ts';

const TITLES = `
	abstract-algebra: Abstract algebra
	abstract-algebra/groups: Groups and permutations
	abstract-algebra/rings-fields: Rings and fields
	algebra: Algebra
	algebra/complex-numbers: Complex numbers
	algebra/equations: Equations and systems
	algebra/equations/linear: Linear equations and systems
	algebra/equations/quadratic: Quadratic equations and functions
	algebra/equations/radical-absolute: Radical, rational and absolute-value equations
	algebra/equations/systems: Nonlinear systems
	algebra/exponentials-logarithms: Exponentials and logarithms
	algebra/floor-functions: Floor, ceiling and fractional part
	algebra/functional-equations: Functional equations
	algebra/functional-equations/integer: Functional equations over the integers
	algebra/functional-equations/real: Functional equations over the reals
	algebra/functions: Functions and graphs
	algebra/inequalities: Inequalities
	algebra/inequalities/cauchy-schwarz: Cauchy-Schwarz, Holder and rearrangement
	algebra/inequalities/convexity: Convexity, Jensen and smoothing
	algebra/inequalities/elementary: Solving and basic inequalities
	algebra/inequalities/means: AM-GM and power means
	algebra/inequalities/optimization: Maximum and minimum of expressions
	algebra/inequalities/symmetric-methods: Schur, Muirhead and SOS
	algebra/manipulation: Algebraic manipulation and identities
	algebra/polynomials: Polynomials
	algebra/polynomials/division-factorization: Division, factorization and irreducibility
	algebra/polynomials/interpolation: Interpolation and finite differences
	algebra/polynomials/real-roots: Real roots of polynomials
	algebra/polynomials/roots-of-unity: Roots of unity
	algebra/polynomials/roots-vieta: Roots and Vieta's formulas
	algebra/polynomials/symmetric: Symmetric polynomials
	algebra/sequences-series: Sequences and series
	algebra/sequences-series/arithmetic-geometric: Arithmetic and geometric sequences
	algebra/sequences-series/recurrences: Recurrence relations
	algebra/sequences-series/sums-products: Sums, products and telescoping
	algebra/trigonometry: Trigonometric functions and identities
	arithmetic: Arithmetic and pre-algebra
	arithmetic/estimation: Estimation and approximation
	arithmetic/exponents-radicals: Powers and roots
	arithmetic/fractions-decimals: Fractions and decimals
	arithmetic/measurement: Units, time and measurement
	arithmetic/operations: Whole-number and integer operations
	arithmetic/patterns: Number patterns
	arithmetic/percent-ratio: Percentages, ratios and proportions
	arithmetic/rates: Rates, work and motion
	arithmetic/word-problems: Word problems
	calculus-analysis: Calculus and analysis
	calculus-analysis/complex-analysis: Complex analysis
	calculus-analysis/differential-equations: Differential equations
	calculus-analysis/differentiation: Derivatives and their applications
	calculus-analysis/integration: Integration
	calculus-analysis/limits-continuity: Limits and continuity
	calculus-analysis/multivariable: Multivariable and vector calculus
	calculus-analysis/multivariable/differential: Partial derivatives and multivariable extrema
	calculus-analysis/multivariable/integrals: Multiple, line and surface integrals
	calculus-analysis/real-analysis: Real analysis
	calculus-analysis/sequences: Limits of sequences
	calculus-analysis/series: Series and power series
	combinatorics: Combinatorics
	combinatorics/advanced-methods: Probabilistic and algebraic methods
	combinatorics/algorithms-processes: Algorithms and processes
	combinatorics/coloring: Coloring arguments
	combinatorics/combinatorial-geometry: Combinatorial geometry
	combinatorics/combinatorial-geometry/lattice: Lattice points
	combinatorics/combinatorial-geometry/points-lines: Point and line configurations
	combinatorics/combinatorial-geometry/tilings: Tilings, dissections and coverings
	combinatorics/counting: Counting
	combinatorics/counting/basic: Permutations, combinations and casework
	combinatorics/counting/binomial: Binomial coefficients and identities
	combinatorics/counting/distributions: Stars and bars and distributions
	combinatorics/counting/double-counting: Counting in two ways
	combinatorics/counting/generating-functions: Generating functions
	combinatorics/counting/inclusion-exclusion: Inclusion-exclusion
	combinatorics/counting/recursion-bijection: Recursion, bijections and lattice paths
	combinatorics/counting/symmetry: Counting with symmetry
	combinatorics/extremal: Extremal principle
	combinatorics/games: Combinatorial games
	combinatorics/graph-theory: Graph theory
	combinatorics/graph-theory/basics: Degrees, paths, cycles and trees
	combinatorics/graph-theory/directed-tournaments: Directed graphs and tournaments
	combinatorics/graph-theory/extremal-ramsey: Extremal graph theory and Ramsey theory
	combinatorics/graph-theory/matchings-flows: Matchings and flows
	combinatorics/graph-theory/planar-coloring: Planar graphs and graph coloring
	combinatorics/grids-boards: Grids, boards and tables
	combinatorics/induction-constructions: Induction and constructions
	combinatorics/invariants: Invariants and monovariants
	combinatorics/pigeonhole: Pigeonhole principle
	combinatorics/sequences-words: Sequences, words and permutations
	combinatorics/sets: Sets, set systems and relations
	geometry: Geometry
	geometry/analytic: Analytic and computational methods
	geometry/analytic/complex-barycentric: Complex and barycentric coordinates
	geometry/analytic/conics: Conic sections
	geometry/analytic/coordinates: Coordinate geometry
	geometry/analytic/vectors: Vectors
	geometry/angle-chasing: Angle chasing
	geometry/area-perimeter: Area and perimeter
	geometry/circles: Circles
	geometry/circles/arcs-chords: Arcs, chords and inscribed angles
	geometry/circles/cyclic-quadrilaterals: Cyclic quadrilaterals
	geometry/circles/power-of-a-point: Power of a point and radical axes
	geometry/circles/tangents: Tangent lines and tangent circles
	geometry/concurrency-collinearity: Concurrency and collinearity
	geometry/configurations: Advanced triangle configurations
	geometry/configurations/classical-points: Classical points, lines and circles
	geometry/configurations/isogonal-symmedian: Isogonal conjugates and symmedians
	geometry/configurations/miquel: Miquel points
	geometry/constructions-loci: Constructions and loci
	geometry/inequalities: Geometric inequalities and extrema
	geometry/length-ratio: Lengths and ratios
	geometry/polygons: Quadrilaterals and polygons
	geometry/polygons/quadrilaterals: Quadrilaterals
	geometry/polygons/regular: Regular and general polygons
	geometry/projective: Projective geometry
	geometry/solid: Solid geometry
	geometry/solid/coordinates-3d: 3D coordinate geometry
	geometry/solid/polyhedra-spheres: Polyhedra, spheres and spatial figures
	geometry/solid/spatial-reasoning: Nets, views and spatial visualization
	geometry/solid/volume-surface: Volume and surface area
	geometry/transformations: Transformations
	geometry/transformations/homothety: Homothety and spiral similarity
	geometry/transformations/inversion: Inversion
	geometry/transformations/isometries: Reflections, rotations and translations
	geometry/triangles: Triangles
	geometry/triangles/centers: Triangle centers and the Euler line
	geometry/triangles/cevians: Cevians, bisectors and medians
	geometry/triangles/congruence-similarity: Congruence and similarity
	geometry/triangles/right-triangles: Right triangles
	geometry/triangles/trigonometry: Triangle trigonometry
	linear-algebra: Linear algebra
	linear-algebra/determinants: Determinants and linear systems
	linear-algebra/eigenvalues: Eigenvalues and diagonalization
	linear-algebra/matrices: Matrices and rank
	linear-algebra/quadratic-forms: Quadratic forms and inner products
	linear-algebra/vector-spaces: Vector spaces and linear maps
	logic-puzzles: Logic and puzzles
	logic-puzzles/logic: Logical reasoning
	logic-puzzles/puzzles: Puzzles and recreational mathematics
	logic-puzzles/visual-patterns: Visual and figure patterns
	number-theory: Number theory
	number-theory/additive-combinatorial: Additive and combinatorial number theory
	number-theory/algebraic: Algebraic number theory
	number-theory/arithmetic-functions: Arithmetic functions
	number-theory/digits-bases: Digits and base representations
	number-theory/diophantine: Diophantine equations
	number-theory/diophantine/descent-vieta-jumping: Infinite descent and Vieta jumping
	number-theory/diophantine/exponential: Exponential Diophantine equations
	number-theory/diophantine/linear: Linear Diophantine equations
	number-theory/diophantine/modular-bounding: Elementary Diophantine methods
	number-theory/diophantine/pell-quadratic: Quadratic Diophantine equations
	number-theory/divisibility: Divisibility and primes
	number-theory/divisibility/divisors: Divisors and divisibility rules
	number-theory/divisibility/factoring-techniques: Factoring tricks (SFFT, Sophie Germain)
	number-theory/divisibility/gcd-lcm: GCD, LCM and the Euclidean algorithm
	number-theory/divisibility/primes: Primes and prime factorization
	number-theory/integers-parity: Integers, parity and perfect powers
	number-theory/modular: Modular arithmetic
	number-theory/modular/congruences: Congruences and residues
	number-theory/modular/crt: Chinese remainder theorem
	number-theory/modular/fermat-euler: Fermat, Euler and Wilson theorems
	number-theory/modular/orders-primitive-roots: Orders and primitive roots
	number-theory/modular/polynomials-mod-p: Polynomials modulo p
	number-theory/modular/quadratic-residues: Quadratic residues
	number-theory/rational-irrational: Rational and irrational numbers
	number-theory/sequences: Integer sequences
	number-theory/valuations: p-adic valuations
	probability-statistics: Probability and statistics
	probability-statistics/classical: Classical probability
	probability-statistics/conditional: Conditional probability and independence
	probability-statistics/distributions: Random variables and distributions
	probability-statistics/expected-value: Expected value
	probability-statistics/geometric: Geometric probability
	probability-statistics/random-processes: Random walks and Markov chains
	probability-statistics/statistics: Data and statistics`;

export const TOPICS: TopicFacet[] = TITLES.trim()
	.split('\n')
	.map((line, index) => {
		const [slug, ...title] = line.trim().split(': ');
		const parent = slug.includes('/') ? slug.slice(0, slug.lastIndexOf('/')) : null;
		return { slug, name: title.join(': '), parent, problemCount: (parent ? 200 : 1000) - index };
	});

/** `AMC 8 1985-1998` is a name for those years only. */
function nameOf(text: string): CompetitionName {
	const [, name, from, to] = /^(.*?)(?: \[(\d*)-(\d*)\])?$/.exec(text)!;
	return { name, yearFrom: Number(from) || null, yearTo: Number(to) || null };
}

const NAMES: Record<string, string> = {
	aime: 'AIME, American Invitational Mathematics Examination',
	ahsme: 'AHSME, American High School Mathematics Examination',
	ajhsme: 'AJHSME, American Junior High School Mathematics Examination, AMC 8 [1985-1998]',
	amc8: 'AMC 8, American Mathematics Competition 8',
	amc10: 'AMC 10, American Mathematics Competition 10',
	amc12: 'AMC 12, American Mathematics Competition 12',
	apmo: 'APMO, Asian Pacific Mathematics Olympiad',
	asu: 'ASU, All-Soviet-Union Mathematical Olympiad, All Russian MO',
	'balkan-mo': 'Balkan MO, Balkan Mathematical Olympiad, BMO',
	bmt: 'BMT, Berkeley Math Tournament',
	'can-euclid': 'CEMC Euclid, Euclid Contest, Euclid, Waterloo Euclid',
	'can-fermat': 'CEMC Fermat, Fermat Contest, Fermat, Waterloo Fermat',
	'chn-tst': 'China TST, China Team Selection Test for the IMO',
	cmimc: 'CMIMC, Carnegie Mellon Informatics and Mathematics Competition',
	'ddr-mo': 'GDR MO, Mathematical Olympiad of the GDR',
	egmo: "EGMO, European Girls' Mathematical Olympiad",
	eotvos: 'Eötvös, Eötvös Loránd Mathematical Competition, Kurschak [1894-1943]',
	'gbr-bmo': 'British MO, British Mathematical Olympiad',
	'hmmt-feb': 'HMMT February, HMMT, HMMT Feb',
	'hmmt-nov': 'HMMT November, HMNT, HMMT Nov',
	igo: 'IGO, Iranian Geometry Olympiad, Iran Geometry Olympiad',
	imo: 'IMO, International Mathematical Olympiad',
	isl: 'IMO Shortlist, ISL, IMOSL, Shortlist, International Mathematical Olympiad Shortlist',
	jbmo: 'JBMO, Junior Balkan Mathematical Olympiad',
	kurschak: 'Kürschák, Kürschák József Mathematical Competition, Kurschak [1947-]',
	limit: 'LIMIT, LIMIT Mathematics Competition',
	moscoworalgeometry: 'Moscow Oral Geometry, Moscow Oral Geometry Olympiad',
	pen: 'PEN, Problems in Elementary Number Theory',
	pumac: 'PUMaC, Princeton University Mathematics Competition',
	putnam: 'Putnam, William Lowell Putnam Mathematical Competition, Putnam Competition',
	rmm: 'RMM, Romanian Master of Mathematics',
	'rmm-sl': 'RMM Shortlist, RMM, Romanian Master of Mathematics Shortlist',
	'rus-mo': 'All-Russian MO, All-Russian Mathematical Olympiad, Russian Olympiad',
	sharygin: 'Sharygin, Sharygin Geometry Olympiad',
	tot: 'Tournament of Towns, ToT',
	usajmo: 'USAJMO, United States of America Junior Mathematical Olympiad, JMO, USOJMO',
	usamo: 'USAMO, United States of America Mathematical Olympiad, USA MO, USOMO',
	'usa-tst': 'USA TST, USA Team Selection Test for the IMO'
};

export const COMPETITIONS: NamedCompetition[] = Object.entries(NAMES).map(([slug, names]) => ({
	slug,
	names: [slug, ...names.split(', ')].map(nameOf)
}));

/** The papers of an edition, by the end of their slugs and by their names within the contest. */
const PAPERS_OF: [competition: string, years: number[], papers: Record<string, string>][] = [
	['imo', [1988, 2011, 2015, 2020], { '': '' }],
	['usamo', [2010, 2015], { '': '' }],
	['aime', [2015, 2019, 2020], { '-i': 'I', '-ii': 'II' }],
	['amc8', [2010, 2020], { '': '' }],
	['ajhsme', [1988, 1990], { '': '' }],
	['amc10', [2015, 2020], { '-a': 'A', '-b': 'B' }],
	['amc12', [2015, 2020], { '-a': 'A', '-b': 'B' }],
	['putnam', [1988, 2019], { '-a': 'Session A', '-b': 'Session B' }],
	[
		'isl',
		[2010],
		{ '-a': 'Algebra', '-c': 'Combinatorics', '-g': 'Geometry', '-n': 'Number Theory' }
	],
	// as the library has it: the letter of a section is in the numbers of its problems
	['isl', [2015], { '': '' }],
	['hmmt-feb', [2010, 2011], { '-alg': 'Algebra', '-geo': 'Geometry', '-guts': 'Guts Round' }],
	['cmimc', [2020], { '-algnt': 'Algebra and Number Theory', '-geo': 'Geometry' }],
	['sharygin', [2010], { '-final': 'Final round' }],
	['moscoworalgeometry', [2010], { '': '' }],
	['ddr-mo', [1967], { '-1966-67': '1966/67' }],
	['can-fermat', [2010], { '': '' }]
];

export const PAPERS: NamedPaper[] = PAPERS_OF.flatMap(([competition, years, papers]) =>
	years.flatMap((year) =>
		Object.entries(papers).map(([ending, name]) => ({
			slug: `${competition}-${year}${ending}`,
			competition,
			year,
			names: [`${year} ${name}`, `-${year}${ending}`]
		}))
	)
);
