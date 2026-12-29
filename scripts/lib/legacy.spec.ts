import { describe, expect, it } from 'vitest';
import {
	legacyCollection,
	legacyOrganisation,
	legacyProblem,
	legacySource,
	parseJsonl
} from './legacy.ts';

const problem = {
	id: 'p1',
	slug: 'AMC10-2018-A-8',
	title: '8',
	source: 's1',
	content: '<p>Text</p>',
	created_at: '2024-05-31T01:50:24+00:00',
	answer: { type: 'select:single', value: 'c', choices: ['a', 'b', 'c', 'd', 'e'] },
	metadata: { tags: 'Introductory_Algebra_Problems', difficulty: 1.5, source_href: 'https://x' }
};

describe('parseJsonl', () => {
	it('reads one row per line and skips blank lines', () => {
		const text =
			'{"id":"a","slug":"S-2018","collection":"c"}\n\n{"id":"b","slug":"S-2019","collection":"c"}\n';
		expect(parseJsonl(text, 'sources.jsonl', legacySource)).toEqual([
			{ id: 'a', slug: 'S-2018', collection: 'c' },
			{ id: 'b', slug: 'S-2019', collection: 'c' }
		]);
		expect(parseJsonl('', 'sources.jsonl', legacySource)).toEqual([]);
	});

	it('names the file and the line of a line that is not JSON', () => {
		const text = '{"id":"a","slug":"S-2018","collection":"c"}\n\n{"id": \n';
		expect(() => parseJsonl(text, 'dir/sources.jsonl', legacySource)).toThrow(
			/^dir\/sources\.jsonl:3: /
		);
	});

	it('names the file, the line and the field of a row of the wrong shape', () => {
		const text =
			'{"id":"a","slug":"S-2018","collection":"c"}\n{"id":"b","slug":7,"collection":"c"}';
		expect(() => parseJsonl(text, 'sources.jsonl', legacySource)).toThrow(
			'sources.jsonl:2: "slug" must be a string'
		);
		expect(() => parseJsonl('[]', 'sources.jsonl', legacySource)).toThrow(
			'sources.jsonl:1: row must be an object'
		);
		expect(() => parseJsonl('null', 'sources.jsonl', legacySource)).toThrow(
			'sources.jsonl:1: row must be an object'
		);
	});
});

describe('row guards', () => {
	it('keep the fields the builder uses and nothing else', () => {
		const organisation = { id: 'o', slug: 'MAA', title: 'Association', common_title: 'MAA' };
		expect(legacyOrganisation({ ...organisation, metadata: '', created_at: 'x' })).toEqual(
			organisation
		);
		expect(legacyCollection({ ...organisation, organization: 'o', metadata: null })).toEqual({
			...organisation,
			organization: 'o'
		});
		expect(legacyProblem({ ...problem, author: null, original: null })).toEqual(problem);
	});

	it('read an absent or null optional field as null', () => {
		expect(legacyProblem({ ...problem, content: null, answer: null, metadata: null })).toEqual({
			...problem,
			content: null,
			answer: null,
			metadata: null
		});
		expect(legacyProblem({ ...problem, metadata: {} }).metadata).toEqual({
			tags: null,
			difficulty: null,
			source_href: null
		});
		const { choices: _, ...withoutChoices } = problem.answer;
		expect(legacyProblem({ ...problem, answer: withoutChoices }).answer).toEqual(withoutChoices);
	});

	it('refuse a field of the wrong type, naming it', () => {
		for (const [change, message] of [
			[{ id: 7 }, '"id" must be a string'],
			[{ created_at: null }, '"created_at" must be a string'],
			[{ content: 7 }, '"content" must be a string or null'],
			[{ answer: 'c' }, '"answer" must be an object'],
			[{ answer: { type: 'select:single', value: 3 } }, '"value" must be a string'],
			[
				{ answer: { type: 'select:single', value: 'c', choices: 'abcde' } },
				'"answer.choices" must be a list of strings'
			],
			[{ metadata: [] }, '"metadata" must be an object'],
			[{ metadata: { difficulty: '1.5' } }, '"difficulty" must be a number or null'],
			[{ metadata: { source_href: 7 } }, '"source_href" must be a string or null']
		] as const) {
			expect(() => legacyProblem({ ...problem, ...change }), message).toThrow(message);
		}
		expect(() => legacyCollection({ id: 'c', slug: 'X', title: 'X', common_title: 'X' })).toThrow(
			'"organization" must be a string'
		);
	});
});
