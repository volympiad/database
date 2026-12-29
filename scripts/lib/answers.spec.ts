import { describe, expect, it } from 'vitest';
import { convertAnswer } from './answers.ts';

describe('convertAnswer', () => {
	it('converts a multiple choice key', () => {
		expect(
			convertAnswer({ type: 'select:single', value: 'c', choices: ['a', 'b', 'c', 'd', 'e'] })
		).toEqual({
			type: 'select:single',
			accepted: ['C'],
			choices: ['A', 'B', 'C', 'D', 'E'],
			note: null
		});
	});

	it('converts a zero-padded integer', () => {
		expect(convertAnswer({ type: 'number:integer', value: '080' })).toEqual({
			type: 'number:integer',
			accepted: ['80'],
			choices: null,
			note: null
		});
	});

	it('splits keys with several accepted values and keeps the remark', () => {
		expect(
			convertAnswer({ type: 'number:integer', value: '080 or 081 (both were accepted)' })
		).toEqual({
			type: 'number:integer',
			accepted: ['80', '81'],
			choices: null,
			note: 'both were accepted'
		});
		const key = convertAnswer({
			type: 'select:single',
			value: 'b (note: this problem was originally stated incorrectly.)'
		})!;
		expect(key.accepted).toEqual(['B']);
		expect(key.note).toBe('this problem was originally stated incorrectly');
	});

	it('refuses an integer key that is not an integer, naming the value', () => {
		// was: stored as the accepted answer "NaN"
		expect(() => convertAnswer({ type: 'number:integer', value: 'abc' })).toThrow(/"abc"/);
		expect(() => convertAnswer({ type: 'number:integer', value: '12 or x' })).toThrow(/"x"/);
		expect(() => convertAnswer({ type: 'number:integer', value: '3.5' })).toThrow(/"3\.5"/);
	});

	it('refuses a thousands separator in an integer key instead of splitting on it', () => {
		// was: "1,000" became the two accepted answers "1" and "0"
		expect(() => convertAnswer({ type: 'number:integer', value: '1,000' })).toThrow(/"1,000"/);
	});

	it('keeps the sign of a negative integer', () => {
		expect(convertAnswer({ type: 'number:integer', value: '-07' })!.accepted).toEqual(['-7']);
	});

	it('returns null when there is no key', () => {
		expect(convertAnswer(null)).toBeNull();
		expect(convertAnswer({ type: 'select:single', value: '' })).toBeNull();
	});
});
