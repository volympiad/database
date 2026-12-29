/**
 * A small hand-written database for the backend tests: every edge the interface promises.
 *
 * It obeys the rules of the v2 schema, because the Postgres tests load it into one: ids are UUIDs,
 * keys fit their answer type, and the primary appearance is the one the schema elects.
 */
import type { Answer, DisplayPolicy, Id, Licence } from '../../vodb-model.ts';
import {
	FIXTURE_VERSION,
	type FixtureData,
	type FixtureProblem,
	type FixtureProvenance
} from './fixture-format.ts';

const provenance = (displayPolicy: DisplayPolicy = 'full'): FixtureProvenance => ({
	sourceName: 'Test Source',
	sourceUrl: 'https://source.example/page',
	retrievedAt: '2026-01-01',
	rightsHolder: 'Test Organisation',
	licences: [],
	attribution: 'Problem © Test Organisation.',
	displayPolicy
});

/** Licences of two of the three hands, one of them without a link. */
export const LAYERED_LICENCES: Licence[] = [
	{ layer: 'intermediary', name: 'CC-BY-SA-3.0', url: null },
	{ layer: 'copy', name: 'MIT', url: 'https://licence.example/mit' }
];

const choice = (letter: string): Answer => ({
	type: 'select:single',
	accepted: [letter],
	choices: ['A', 'B', 'C', 'D', 'E'],
	note: null
});

/** Problems by the name the tests use for them. */
const PROBLEM_NAMES = [
	...['p1', 'p2', 'p3', 'p4', 'p5', 'p6'],
	...Array.from({ length: 7 }, (_, index) => `f${index + 2}`),
	...['u1', 'u2', 'u3', 'u4']
];

/** The id of a problem of the test data, by its name. */
export function idOf(name: string): Id {
	const at = PROBLEM_NAMES.indexOf(name);
	if (at === -1) throw new Error(`The test data has no problem "${name}".`);
	return `00000000-0000-4000-8000-${String(at + 1).padStart(12, '0')}`;
}

/** The name of a problem of the test data, by its id; an id it does not know is returned as it is. */
export const nameOf = (id: Id) => PROBLEM_NAMES.find((name) => idOf(name) === id) ?? id;

function problem(
	name: string,
	source: string,
	extra: Partial<FixtureProblem> = {}
): FixtureProblem {
	return {
		id: idOf(name),
		answerType: 'select:single',
		requiresProof: false,
		difficulty: null,
		topics: [],
		provenance: provenance(),
		statements: [{ language: 'en', source, html: `<p>${source}</p>` }],
		answer: choice('A'),
		...extra
	};
}

/**
 * How the fillers are answered that are not multiple choice: f6 with a proof that has an answer, f7 with a fraction, and
 * of f8 nobody knows.
 */
const FILLER_ANSWERS: Record<number, Partial<FixtureProblem>> = {
	4: {
		answerType: 'text:free',
		requiresProof: true,
		answer: { type: 'text:free', accepted: ['all primes'], choices: null, note: null }
	},
	5: {
		answerType: 'number:rational',
		answer: { type: 'number:rational', accepted: ['1/2'], choices: null, note: null }
	},
	6: { answerType: null, answer: null }
};

/** The key of p3. It occurs nowhere else, so finding it in a response is a leak. */
export const SECRET = '424298761234567890123';

export function testData(): FixtureData {
	return {
		version: FIXTURE_VERSION,
		meta: { builtAt: '2026-01-01T00:00:00Z', builder: 'test', source: 'test', counts: {} },
		topics: [
			{ slug: 'algebra', name: 'Algebra', parent: null },
			{ slug: 'combinatorics', name: 'Combinatorics', parent: null },
			{ slug: 'geometry', name: 'Geometry', parent: null },
			{ slug: 'number-theory', name: 'Number Theory', parent: null },
			{ slug: 'geometry/trigonometry', name: 'Trigonometry', parent: 'geometry' }
		],
		organisations: [
			{
				id: 'o-maa',
				slug: 'maa',
				name: 'Mathematical Association',
				shortName: 'MAA',
				country: 'US',
				url: null
			},
			{ id: 'o-imo', slug: 'imo', name: 'IMO Board', shortName: 'IMO', country: null, url: null },
			{ id: 'o-empty', slug: 'empty', name: 'Empty Org', shortName: 'EO', country: 'FR', url: null }
		],
		competitions: [
			{
				id: 'c-10',
				slug: 'amc10',
				organisationId: 'o-maa',
				name: 'Competition 10',
				shortName: 'AMC 10',
				aliases: ['Américan Contest Ten']
			},
			{
				id: 'c-12',
				slug: 'amc12',
				organisationId: 'o-maa',
				name: 'Competition 12',
				shortName: 'AMC 12',
				aliases: []
			},
			{
				id: 'c-imo',
				slug: 'imo',
				organisationId: 'o-imo',
				name: 'International Olympiad',
				shortName: 'IMO',
				aliases: []
			},
			{
				id: 'c-empty',
				slug: 'nothing',
				organisationId: 'o-empty',
				name: 'Nothing',
				shortName: 'NO',
				aliases: []
			}
		],
		contests: [
			{
				id: 't-10-18a',
				slug: 'amc10-2018-a',
				competitionId: 'c-10',
				year: 2018,
				paper: 'A',
				name: '2018 AMC 10A',
				editionTitle: '2018 AMC 10',
				date: null,
				fullCount: 25
			},
			{
				id: 't-12-18a',
				slug: 'amc12-2018-a',
				competitionId: 'c-12',
				year: 2018,
				paper: 'A',
				name: '2018 AMC 12A',
				editionTitle: '2018 AMC 12',
				date: null
			},
			{
				id: 't-10-19b',
				slug: 'amc10-2019-b',
				competitionId: 'c-10',
				year: 2019,
				paper: 'B',
				name: '2019 AMC 10B',
				editionTitle: '2019 AMC 10',
				date: null
			},
			{
				id: 't-imo-20',
				slug: 'imo-2020',
				competitionId: 'c-imo',
				year: 2020,
				paper: null,
				name: 'IMO 2020',
				editionTitle: 'IMO 2020',
				date: '2020-09-21'
			}
		],
		problems: [
			problem('p1', 'Find the sum $x+y$ of two numbers.', {
				topics: ['algebra'],
				difficulty: 1,
				answer: choice('C')
			}),
			// set in two papers; has a figure, and two accepted answers
			problem('p2', 'A triangle has angle $\\theta$. Find $\\sin\\theta$.', {
				answer: { ...choice('B'), accepted: ['B', 'D'], note: 'Both answers were accepted' },
				topics: ['geometry/trigonometry'],
				difficulty: 2,
				statements: [
					{
						language: 'en',
						source: 'A triangle has angle $\\theta$. Find $\\sin\\theta$.',
						html: '<p>A triangle.</p><figure data-asset="aaaaaaaaaaaaaaaa"></figure>'
					}
				]
			}),
			problem('p3', 'How many primes divide $2018$?', {
				topics: ['number-theory'],
				difficulty: 5.5,
				answerType: 'number:integer',
				answer: { type: 'number:integer', accepted: [SECRET], choices: null, note: null },
				// the holder states no licence; the transcription and the data set do
				provenance: {
					...provenance(),
					sourceName: 'Licensed Archive',
					licences: LAYERED_LICENCES
				}
			}),
			// listed without its statement
			problem('p4', 'This triangle text must never be shown or searched.', {
				provenance: provenance('link_only')
			}),
			// a proof problem in two languages
			problem('p5', 'Prove that every triangle tournament has a winner.', {
				topics: ['combinatorics'],
				difficulty: 8,
				answerType: 'proof',
				requiresProof: true,
				answer: null,
				statements: [
					{
						language: 'en',
						source: 'Prove that every triangle tournament has a winner.',
						html: '<p>EN</p>'
					},
					{ language: 'fr', source: 'Montrer que tout tournoi a un vainqueur.', html: '<p>FR</p>' }
				]
			}),
			problem('p6', 'Hidden problem.', { provenance: provenance('hidden') }),
			...Array.from({ length: 7 }, (_, index) =>
				problem(`f${index + 2}`, `Filler number ${index + 2}.`, {
					difficulty: 3 + index / 10,
					...FILLER_ANSWERS[index]
				})
			)
		],
		appearances: [
			{
				problemId: idOf('p1'),
				competitionId: 'c-10',
				contestId: 't-10-18a',
				label: '1',
				printedLabel: null,
				ordinal: 1,
				primary: true,
				sourceUrl: 'https://source.example/1'
			},
			{
				problemId: idOf('p2'),
				competitionId: 'c-10',
				contestId: 't-10-18a',
				label: '2',
				printedLabel: null,
				ordinal: 2,
				primary: false,
				sourceUrl: null
			},
			{
				problemId: idOf('p2'),
				competitionId: 'c-12',
				contestId: 't-12-18a',
				label: '1',
				printedLabel: null,
				ordinal: 1,
				primary: true,
				sourceUrl: null
			},
			{
				problemId: idOf('p3'),
				competitionId: 'c-12',
				contestId: 't-12-18a',
				label: '2',
				printedLabel: null,
				ordinal: 2,
				primary: true,
				sourceUrl: null
			},
			{
				problemId: idOf('p4'),
				competitionId: 'c-10',
				contestId: 't-10-19b',
				label: '1',
				printedLabel: null,
				ordinal: 1,
				primary: true,
				sourceUrl: 'https://source.example/4'
			},
			{
				problemId: idOf('p5'),
				competitionId: 'c-imo',
				contestId: 't-imo-20',
				label: '1',
				printedLabel: null,
				ordinal: 1,
				primary: true,
				sourceUrl: null
			},
			{
				problemId: idOf('p6'),
				competitionId: 'c-imo',
				contestId: 't-imo-20',
				label: '2',
				printedLabel: null,
				ordinal: 2,
				primary: true,
				sourceUrl: null
			},
			...Array.from({ length: 7 }, (_, index) => ({
				problemId: idOf(`f${index + 2}`),
				competitionId: 'c-10',
				contestId: 't-10-19b',
				label: String(index + 2),
				printedLabel: null,
				ordinal: index + 2,
				primary: true,
				sourceUrl: null
			}))
		],
		assets: [
			{
				id: 'aaaaaaaaaaaaaaaa',
				kind: 'asymptote',
				alt: 'Diagram',
				size: { width: 120, height: 80 }
			}
		],
		aliases: { 'OLD10-1': idOf('p1'), 'OLD12-1': idOf('p2'), 'OLDIMO-2': idOf('p6') }
	};
}

/**
 * The test data and four problems whose place is known in part: u1 and u2 in the paper that holds
 * p4 and the fillers, marked "O10" and "O9" by their source; u3 in a competition alone; and u4 in
 * two of them, neither with a number.
 */
export function partlyPlacedData(): FixtureData {
	const data = testData();
	const paper = { competitionId: 'c-10', contestId: 't-10-19b' };
	const unplaced = { competitionId: 'c-empty', contestId: null };
	const place = (
		name: string,
		at: { competitionId: Id; contestId: Id | null },
		printedLabel: string | null = null,
		primary = true
	) => ({
		problemId: idOf(name),
		...at,
		label: null,
		printedLabel,
		ordinal: null,
		primary,
		sourceUrl: null
	});
	return {
		...data,
		problems: [
			...data.problems,
			...['u1', 'u2', 'u3', 'u4'].map((name) => problem(name, `Orphan ${name} of the archive.`))
		],
		appearances: [
			...data.appearances,
			place('u1', paper, 'O10'),
			place('u2', paper, 'O9'),
			place('u3', unplaced, '1988 Nothing'),
			place('u4', { competitionId: 'c-12', contestId: 't-12-18a' }),
			place('u4', unplaced, null, false)
		],
		aliases: { ...data.aliases, 'OLD-U1': idOf('u1'), 'OLD-U3': idOf('u3') }
	};
}
