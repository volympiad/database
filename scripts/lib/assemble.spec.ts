import { describe, expect, it } from 'vitest';
import { assembleFixture } from './assemble.ts';
import type { LegacyExport, LegacyProblem, LegacySource } from './legacy.ts';

const ORGANISATIONS = [
	{ id: 'o-maa', slug: 'MAA', title: 'Mathematical Association', common_title: 'MAA' },
	{ id: 'o-imo', slug: 'IMO', title: 'Olympiad Board', common_title: 'IMO Board' }
];

const collection = (id: string, slug: string, common_title: string, organization = 'o-maa') => ({
	id,
	slug,
	title: `${common_title} in full`,
	common_title,
	organization
});
const COLLECTIONS = [
	collection('c-12', 'AMC12', 'AMC 12'),
	collection('c-10', 'AMC10', 'AMC 10'),
	collection('c-8', 'AMC8', 'AMC 8'),
	collection('c-aime', 'AIME', 'AIME'),
	collection('c-imo', 'IMO', 'IMO', 'o-imo')
];

const SOURCES: LegacySource[] = [
	{ id: 's-10a', slug: 'AMC10-2018-A', collection: 'c-10' },
	{ id: 's-12a', slug: 'AMC12-2018-A', collection: 'c-12' },
	{ id: 's-12b', slug: 'AMC12-2018-B', collection: 'c-12' },
	{ id: 's-10fb', slug: 'AMC10-2021-FallB', collection: 'c-10' },
	{ id: 's-8', slug: 'AMC8-2010', collection: 'c-8' },
	{ id: 's-8a', slug: 'AMC8-2018-A', collection: 'c-8' },
	{ id: 's-aime', slug: 'AIME-2020-II', collection: 'c-aime' },
	{ id: 's-imo', slug: 'IMO-2020', collection: 'c-imo' }
];

/** Long enough to be compared between papers. */
const TEXT = 'How many positive integers less than one thousand are divisible by seven?';

function row(
	id: string,
	source: string,
	title: string,
	extra: Partial<LegacyProblem> = {}
): LegacyProblem {
	return {
		id,
		slug: `SLUG-${id}`,
		title,
		source,
		content: `<p>${TEXT}</p>`,
		created_at: '2024-05-31T01:50:24.530951+00:00',
		answer: { type: 'select:single', value: 'c' },
		metadata: null,
		...extra
	};
}

const assemble = (problems: LegacyProblem[], other: Partial<LegacyExport> = {}) =>
	assembleFixture(
		{
			organisations: ORGANISATIONS,
			collections: COLLECTIONS,
			sources: SOURCES,
			problems,
			...other
		},
		{ builtAt: '2026-01-01T00:00:00.000Z', builder: 'test-builder' }
	);

describe('papers', () => {
	it('reads the competition, the year and the paper from the legacy source slug', () => {
		const { fixture } = assemble([
			row('a', 's-10a', '1'),
			row('b', 's-10fb', '1'),
			row('c', 's-8', '1')
		]);
		// in the order of their slugs, numbers compared as numbers
		expect(fixture.contests).toEqual([
			{
				id: 's-8',
				slug: 'amc8-2010',
				competitionId: 'c-8',
				year: 2010,
				paper: null,
				name: '2010 AMC 8',
				editionTitle: '2010 AMC 8',
				date: null
			},
			{
				id: 's-10a',
				slug: 'amc10-2018-a',
				competitionId: 'c-10',
				year: 2018,
				paper: 'A',
				name: '2018 AMC 10A',
				editionTitle: '2018 AMC 10',
				date: null
			},
			{
				id: 's-10fb',
				slug: 'amc10-2021-fall-b',
				competitionId: 'c-10',
				year: 2021,
				paper: 'Fall B',
				name: '2021 Fall AMC 10B',
				editionTitle: '2021 Fall AMC 10',
				date: null
			}
		]);
	});

	it('refuses a source slug that names no year, with the row and the slug', () => {
		// was: the empty year was read as year 0, and 1e3 as the year 1000
		for (const slug of ['AMC10-A', 'AMC10', 'AMC10-', 'AMC10--A', 'AMC10-1e3', 'AMC10-18-A']) {
			const sources = [...SOURCES, { id: 's-bad', slug, collection: 'c-10' }];
			expect(() => assemble([], { sources }), slug).toThrow(
				`vodb_sources row s-bad: slug "${slug}" names no year`
			);
		}
	});

	it('refuses a collection whose organisation is not exported, with both ids', () => {
		const collections = [...COLLECTIONS, collection('c-x', 'X', 'X', 'o-nowhere')];
		expect(() => assemble([], { collections })).toThrow(
			/vodb_collections row c-x \(X\): organisation o-nowhere/
		);
	});

	it('keeps only the organisations, competitions and papers that hold a problem', () => {
		const { fixture } = assemble([row('a', 's-10a', '1')]);
		expect(fixture.organisations).toEqual([
			{
				id: 'o-maa',
				slug: 'maa',
				name: 'Mathematical Association',
				shortName: 'MAA',
				country: 'US',
				url: 'https://maa.org'
			}
		]);
		expect(fixture.competitions).toEqual([
			{
				id: 'c-10',
				slug: 'amc10',
				organisationId: 'o-maa',
				name: 'AMC 10 in full',
				shortName: 'AMC 10',
				aliases: []
			}
		]);
		expect(fixture.contests.map((contest) => contest.id)).toEqual(['s-10a']);
		expect(fixture.meta.counts).toMatchObject({ contests: 1, competitions: 1, organisations: 1 });
	});
});

describe('rows that are not problems', () => {
	it('drops a row numbered beyond its paper, not numbered, or of a paper that is not exported', () => {
		const { fixture } = assemble([
			row('amc-25', 's-10a', '25'),
			row('amc-26', 's-10a', '26'),
			row('aime-15', 's-aime', '15'),
			row('aime-16', 's-aime', '16'),
			row('zero', 's-10a', '0'),
			row('words', 's-10a', 'Problem'),
			row('orphan', 's-nowhere', '1'),
			// a competition without a known length keeps every number
			row('imo-30', 's-imo', '30')
		]);
		expect(fixture.problems.map((problem) => problem.id)).toEqual(['aime-15', 'amc-25', 'imo-30']);
		expect(fixture.meta.counts).toMatchObject({ legacyRows: 8, droppedRows: 5, problems: 3 });
		expect(Object.keys(fixture.aliases)).toEqual(['SLUG-amc-25', 'SLUG-aime-15', 'SLUG-imo-30']);
	});
});

describe('problems set in two papers', () => {
	it('makes the AMC 10 and AMC 12 rows of one sitting with the same text and key ONE problem', () => {
		const { fixture } = assemble([
			row('ten', 's-10a', '8', {
				metadata: { tags: 'Introductory_Number_Theory_Problems', difficulty: 2, source_href: 'u10' }
			}),
			// white space does not make a different text
			row('twelve', 's-12a', '5', {
				content: `<p>${TEXT.replace(/ /g, '\n  ')}</p>`,
				metadata: { tags: 'Introductory_Algebra_Problems', difficulty: 1, source_href: 'u12' }
			})
		]);
		expect(fixture.problems).toHaveLength(1);
		expect(fixture.problems[0]).toMatchObject({
			id: 'twelve',
			topics: ['algebra', 'number-theory']
		});
		expect(fixture.appearances).toEqual([
			{
				problemId: 'twelve',
				competitionId: 'c-10',
				contestId: 's-10a',
				label: '8',
				printedLabel: null,
				ordinal: 8,
				primary: false,
				sourceUrl: 'u10'
			},
			{
				problemId: 'twelve',
				competitionId: 'c-12',
				contestId: 's-12a',
				label: '5',
				printedLabel: null,
				ordinal: 5,
				primary: true,
				sourceUrl: 'u12'
			}
		]);
		// both old addresses lead to the one problem
		expect(fixture.aliases).toEqual({ 'SLUG-ten': 'twelve', 'SLUG-twelve': 'twelve' });
		expect(fixture.meta.counts).toMatchObject({
			legacyRows: 2,
			problems: 1,
			appearances: 2,
			mergedCrossListings: 1
		});
	});

	it('keeps rows apart when one condition of a shared problem fails', () => {
		const cases: [why: string, rows: LegacyProblem[]][] = [
			[
				'the keys differ',
				[
					row('a', 's-10a', '8'),
					row('b', 's-12a', '5', { answer: { type: 'select:single', value: 'd' } })
				]
			],
			['the sittings differ', [row('a', 's-10a', '8'), row('b', 's-12b', '5')]],
			[
				'the text is too short to identify a problem',
				[
					row('a', 's-10a', '8', { content: '<p>See the figure.</p>' }),
					row('b', 's-12a', '5', { content: '<p>See the figure.</p>' })
				]
			],
			[
				'one of the competitions shares no problems',
				[row('a', 's-10a', '8'), row('b', 's-8a', '5')]
			],
			[
				'two of the rows are in the same paper',
				[row('a', 's-10a', '8'), row('b', 's-10a', '9'), row('c', 's-12a', '5')]
			]
		];
		for (const [why, rows] of cases) {
			const { fixture } = assemble(rows);
			expect(fixture.problems, why).toHaveLength(rows.length);
			expect(
				fixture.appearances.every((appearance) => appearance.primary),
				why
			).toBe(true);
			expect(fixture.meta.counts.mergedCrossListings, why).toBe(0);
		}
	});

	// the rule of vodb.elect_primary(): AMC 12 before AMC 10
	it('files a shared problem under the harder paper, whatever order the rows come in', () => {
		const ten = row('ten', 's-10a', '8');
		const twelve = row('twelve', 's-12a', '5', {
			metadata: { tags: null, difficulty: null, source_href: 'u12' }
		});
		for (const rows of [
			[ten, twelve],
			[twelve, ten]
		]) {
			const { fixture } = assemble(rows);
			expect(fixture.problems.map((problem) => problem.id)).toEqual(['twelve']);
			expect(fixture.problems[0].provenance.sourceUrl).toBe('u12');
			expect(
				fixture.appearances.map((appearance) => [appearance.contestId, appearance.primary])
			).toEqual([
				['s-10a', false],
				['s-12a', true]
			]);
		}
	});
});

describe('what a problem carries', () => {
	it('takes key, difficulty and provenance from the row it is filed under', () => {
		const { fixture } = assemble([
			row('a', 's-aime', '3', {
				answer: { type: 'number:integer', value: '080' },
				metadata: { tags: null, difficulty: 3.14159, source_href: 'https://wiki.example/a' }
			}),
			row('b', 's-10a', '1', { answer: null })
		]);
		expect(fixture.problems[0]).toEqual({
			id: 'a',
			answerType: 'number:integer',
			requiresProof: false,
			difficulty: 3.1,
			topics: [],
			provenance: {
				sourceName: 'AoPS Wiki',
				sourceUrl: 'https://wiki.example/a',
				retrievedAt: '2024-05-31',
				rightsHolder: 'Mathematical Association',
				licences: [],
				attribution: 'Problem © Mathematical Association. Text as transcribed on the AoPS Wiki.',
				displayPolicy: 'full'
			},
			statements: [{ language: 'en', source: TEXT, html: `<p>${TEXT}</p>` }],
			answer: { type: 'number:integer', accepted: ['80'], choices: null, note: null }
		});
		expect(fixture.problems[1]).toMatchObject({
			id: 'b',
			answerType: null,
			difficulty: null,
			answer: null
		});
	});

	it('lists a row without a usable statement as link-only and does not store its text', () => {
		const { fixture, report } = assemble([
			row('empty', 's-10a', '1', { content: null }),
			row('pointer', 's-10a', '2', {
				content: '<p>Also refer to the 2007 AMC 10B #25 (same problem)</p>'
			}),
			row('fine', 's-10a', '3')
		]);
		for (const problem of fixture.problems.filter((entry) => entry.id !== 'fine')) {
			expect(problem.provenance.displayPolicy, problem.id).toBe('link_only');
			expect(problem.statements, problem.id).toEqual([{ language: 'en', source: '', html: '' }]);
		}
		expect(report.defects).toEqual({
			cross_reference: ['SLUG-pointer'],
			answer_in_statement: [],
			unrenderable_formula: []
		});
		expect(fixture.meta.counts).toMatchObject({
			problems: 3,
			linkOnly: 2,
			linkOnlyCrossReference: 1,
			linkOnlyAnswerInStatement: 0,
			linkOnlyUnrenderable: 0
		});
	});

	it('reports a formula KaTeX rejects and keeps its statement off the page', () => {
		const { fixture, report } = assemble([
			row('broken', 's-10a', '1', {
				content: '<p>Evaluate <img class="latex" alt="$\\nosuchcommand{3}$"> exactly.</p>'
			})
		]);
		expect(fixture.problems[0].statements[0].html).toBe('');
		expect(report).toMatchObject({
			defects: { unrenderable_formula: ['SLUG-broken'] },
			katexErrors: 1,
			katexErrorSamples: ['\\nosuchcommand{3}']
		});
		expect(fixture.meta.counts).toMatchObject({
			formulas: 1,
			katexErrors: 1,
			linkOnlyUnrenderable: 1
		});
	});

	it('keeps the source of a figure only when its statement is stored', () => {
		const figure = (code: string) => `<img class="latexcenter" alt="[asy] ${code} [/asy]">`;
		const { fixture, assetSources } = assemble([
			row('shown', 's-10a', '1', { content: `<p>${TEXT}</p>${figure('dot((0,0));')}` }),
			// a solution filed as the statement: it boxes a choice
			row('solution', 's-10a', '2', {
				content: `<p>So the answer is <img class="latex" alt="$\\boxed{\\textbf{(C)}\\ 4}$">.</p>${figure('dot((1,1));')}`
			})
		]);
		expect(fixture.assets).toEqual([{ id: expect.any(String), kind: 'asymptote', alt: 'Diagram' }]);
		expect(assetSources).toEqual({
			[fixture.assets[0].id]: { kind: 'asymptote', source: 'dot((0,0));' }
		});
		expect(fixture.meta.counts.assets).toBe(1);
	});

	it('names the row whose integer key is not an integer', () => {
		expect(() =>
			assemble([row('a', 's-aime', '3', { answer: { type: 'number:integer', value: '1,000' } })])
		).toThrow('vodb_problems_new row SLUG-a: integer answer key "1,000" is not an integer');
	});
});

describe('the file', () => {
	it('carries the build stamp it was given and the topic tree', () => {
		const { fixture } = assemble([row('a', 's-10a', '1')]);
		expect(fixture.meta).toMatchObject({
			builtAt: '2026-01-01T00:00:00.000Z',
			builder: 'test-builder'
		});
		expect(fixture.topics.map((topic) => topic.slug)).toContain('number-theory');
	});

	it('orders problems by id and appearances by paper and number, whatever the export order', () => {
		const { fixture } = assemble([
			row('z', 's-10a', '2'),
			row('m', 's-12a', '1', {
				content: '<p>Another problem altogether, long enough to compare.</p>'
			}),
			row('a', 's-10a', '10', { content: '<p>A third problem, which is also long enough.</p>' })
		]);
		expect(fixture.problems.map((problem) => problem.id)).toEqual(['a', 'm', 'z']);
		expect(
			fixture.appearances.map((appearance) => [appearance.contestId, appearance.ordinal])
		).toEqual([
			['s-10a', 2],
			['s-10a', 10],
			['s-12a', 1]
		]);
	});
});
