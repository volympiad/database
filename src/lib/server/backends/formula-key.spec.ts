import { describe, expect, it } from 'vitest';
import { formulaFinder, formulaKey, formulasOf } from './formula-key.ts';
import { ONE_FORMULA } from './formula-key.testdata.ts';

describe('formulaKey', () => {
	it.each(ONE_FORMULA)('gives %s for every way to write it', (key, ...ways) => {
		for (const way of ways) expect(formulaKey(way), way).toBe(key);
	});

	it('keeps what is another formula apart', () => {
		expect(formulaKey('a^2-b^2')).not.toBe(formulaKey('a^2+b^2'));
		expect(formulaKey('\\lambda')).not.toBe(formulaKey('lambda \\cdot 2'));
		// the start of another command
		expect(formulaKey('\\leftarrow')).toBe('leftarrow');
	});
});

it('formulaFinder takes no number for a part of another', () => {
	const holds = (text: string, asked: string) =>
		formulaFinder(formulaKey(asked))(formulasOf(`$${text}$`));
	expect(holds('m = n^2 + 1', 'n^2+1')).toBe(true);
	expect(holds('n^2 + 1.', 'n^2+1')).toBe(true);
	expect(holds('n^2 + 100', 'n^2+1')).toBe(false);
	expect(holds('n^2 + 1.5', 'n^2+1')).toBe(false);
	expect(holds('12 + x', '2+x')).toBe(false);
	expect(holds('n \\cdot 2^{n-1}', '2^n-1')).toBe(false);
	expect(holds('2^{n-1}', '2^(n-1)')).toBe(true);
});

it('formulasOf takes the formulas of a text, and no letter or price', () => {
	const text = 'Let $n$ cost \\$5. Prove $$a^2 + b^2 = c^2$$ for $n \\ge 3$.';
	expect(formulasOf(text)).toBe('a^2+b^2=c^2¦n>=3');
	expect(formulasOf('no formula')).toBe('');
});
