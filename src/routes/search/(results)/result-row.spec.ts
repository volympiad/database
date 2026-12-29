import { expect, it } from 'vitest';
import { ANSWER_TYPES } from '#lib/catalogue/answer-types.ts';
import type { ProblemSummary } from '#lib/vodb-model.ts';
import { resultRows } from './result-row.ts';

const subject = (slug: string) => ({ slug, name: slug });

const PROBLEM: ProblemSummary = {
	id: 'p',
	slug: 'imo-2001-1',
	appearance: {
		competition: { slug: 'imo', shortName: 'IMO' },
		organisation: null,
		contest: null,
		label: '1',
		printedLabel: null,
		ordinal: null,
		slug: 'imo-2001-1',
		sourceUrl: null
	},
	title: 'IMO 2001 Problem 1',
	answerType: 'proof',
	difficulty: null,
	subjects: [subject('algebra'), subject('geometry')],
	topics: [],
	languages: ['en', 'ru'],
	displayPolicy: 'full',
	statementLanguage: 'ru',
	isDefaultText: false,
	statementHtml: '<p>First.</p><ul><li>(A)</li></ul>',
	attribution: null
};

const rowOf = (changes: Partial<ProblemSummary> = {}) =>
	resultRows([{ ...PROBLEM, ...changes }])[0];

it('holds the beginning of the text, and the language to open it in', () => {
	// was: the first of its subjects beside every problem, which is a hint
	expect(rowOf()).toEqual({
		id: 'p',
		slug: 'imo-2001-1',
		title: 'IMO 2001 Problem 1',
		answerType: null,
		difficulty: null,
		excerptHtml: 'First.',
		language: 'ru',
		otherLanguage: 'ru'
	});
	expect(rowOf({ statementHtml: null }).excerptHtml).toBeNull();
});

// was: "Integer" twenty times over in a list of problems of the AIME
it('names the type of an answer only where the problems differ in it', () => {
	const typesOf = (...types: ProblemSummary['answerType'][]) =>
		resultRows(types.map((answerType) => ({ ...PROBLEM, answerType }))).map(
			({ answerType }) => answerType
		);
	expect(typesOf('proof', 'proof')).toEqual([null, null]);
	expect(typesOf('proof', 'number:integer', null)).toEqual([
		ANSWER_TYPES.proof.name,
		ANSWER_TYPES['number:integer'].name,
		null
	]);
	// two that are kept apart in the library and go by one name
	expect(typesOf('number:rational', 'number:real')).toEqual([null, null]);
});
