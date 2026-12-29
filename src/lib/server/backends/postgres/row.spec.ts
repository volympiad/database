import { describe, expect, it } from 'vitest';
import { flag, listOf, nullable, number, oneOf, readRow, readRows, record, text } from './row.ts';

describe('readRows', () => {
	it('gives the declared columns and drops the others', () => {
		const rows = [{ id: 'a', count: 1, extra: true }];
		expect(readRows('q', rows, { id: text, count: number })).toEqual([{ id: 'a', count: 1 }]);
	});

	it('names the query, the row and the place inside a nested value', () => {
		const shape = { items: listOf(record({ label: text })) };
		const rows = [{ items: [] }, { items: [{ label: 'A' }, { label: null }] }];
		expect(() => readRows('options', rows, shape)).toThrow(
			'Query "options", row 2, items.1.label: expected text, got null'
		);
	});

	it('refuses a missing column, and what the driver hands over uncast', () => {
		expect(() => readRows('q', [{}], { id: text })).toThrow('id: expected text, got undefined');
		expect(() => readRows('q', [{ n: '12' }], { n: number })).toThrow('n: expected a number');
		expect(() => readRows('q', [{ n: NaN }], { n: number })).toThrow('n: expected a number');
		expect(() => readRows('q', [{ ok: 't' }], { ok: flag })).toThrow('ok: expected a boolean');
	});

	it('lets NULL through only where it is declared', () => {
		expect(readRows('q', [{ n: null }], { n: nullable(number) })).toEqual([{ n: null }]);
		expect(() => readRows('q', [{ n: null }], { n: number })).toThrow('got null');
	});

	it('refuses a value outside a list of allowed ones', () => {
		expect(() => readRows('q', [{ s: 'c' }], { s: oneOf('a', 'b') })).toThrow('one of a, b');
	});
});

describe('readRow', () => {
	it('wants exactly one row', () => {
		expect(readRow('q', [{ n: 1 }], { n: number })).toEqual({ n: 1 });
		expect(() => readRow('q', [], { n: number })).toThrow('Query "q" gave 0 rows, expected 1');
	});
});
