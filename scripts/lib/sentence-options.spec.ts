import { describe, expect, it } from 'vitest';
import { unwrapSentence } from './sentence-options.ts';

describe('unwrapSentence', () => {
	it('sets the words of a sentence as text and keeps its formulas', () => {
		expect(
			unwrapSentence(
				'$\\text{The temperature was cooler than } 80^{\\circ} \\text{F or not sunny.}$'
			)
		).toBe('The temperature was cooler than $80^{\\circ}$F or not sunny\\.');
		expect(unwrapSentence('$\\text{There cannot be two scores of }0\\text{.}$')).toBe(
			'There cannot be two scores of $0$\\.'
		);
	});

	it('knows a sentence whose formulas leave only short runs of words', () => {
		expect(unwrapSentence('$\\text{She rounds } a \\text{ and } b \\text{ up, not } c$')).toBe(
			'She rounds $a$ and $b$ up\\, not $c$'
		);
	});

	it('keeps a control space as a space', () => {
		expect(unwrapSentence('$7\\ \\text{divides the number of teams}$')).toBe(
			'$7$ divides the number of teams'
		);
	});

	it('lets nothing in the words act as Markdown', () => {
		expect(unwrapSentence('$\\text{exactly 50\\% of [all] *scores*}$')).toBe(
			'exactly 50\\% of \\[all\\] \\*scores\\*'
		);
	});

	it.each([
		'$\\text{median} < \\text{mode}$', // labels, not a sentence
		'$\\frac12$',
		'the value $x$ and $\\text{a sentence that is long enough}$', // text already
		'$x_\\text{the largest possible value}$',
		''
	])('leaves %j alone', (markdown) => {
		expect(unwrapSentence(markdown)).toBe(markdown);
	});
});
