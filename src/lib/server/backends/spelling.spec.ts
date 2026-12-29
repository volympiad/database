import { describe, expect, it } from 'vitest';
import { createSpelling, didYouMean, distance } from './spelling.ts';
import { STATEMENT_WORDS } from './statement-words.ts';

it('counts the letters between two words, up to a limit', () => {
	expect(distance('circle', 'circle', 2)).toBe(0);
	expect(distance('pigenhole', 'pigeonhole', 2)).toBe(1);
	expect(distance('tirangle', 'triangle', 2)).toBe(1); // swapped
	expect(distance('combinitoric', 'combinatorics', 2)).toBe(2);
	expect(distance('algebra', 'geometry', 2)).toBe(3);
	expect(distance('a', 'abcdefgh', 2)).toBe(3);
});

describe('the spelling of a query', () => {
	const right = createSpelling([
		['pigeonhole', 'principle'],
		['cyclic', 'quadrilaterals'],
		['putnam'],
		['geometry'],
		['imo']
	]);

	it('is put right to the words of names', () => {
		expect(right('pigenhole')).toBe('pigeonhole');
		expect(right('Pigenhole principel')).toBe('pigeonhole principle');
		expect(right('cylic quadrilaterals')).toBe('cyclic quadrilaterals');
		expect(right('putnum 2019 geometri')).toBe('putnam 2019 geometry');
	});

	it('is left where it is right, or like nothing we know', () => {
		for (const query of ['pigeonhole', 'geometry 2019', 'zzzzz', '']) {
			expect(right(query), query).toBeNull();
		}
		// a short word is near to too many: "imp" is no IMO
		expect(right('imp')).toBeNull();
		// two letters of a word of six are another word
		expect(right('cyclone')).toBeNull();
	});
});

// was: only the words of names were put right, and "isoceles" found the few texts that misspell it
describe('the spelling of words of the texts', () => {
	const right = createSpelling([['cauchy', 'schwarz']], STATEMENT_WORDS);

	it.each([
		['isoceles', 'isosceles'],
		['isoceles triangel', 'isosceles triangle'],
		['paralelogram', 'parallelogram'],
		['parralel lines', 'parallel lines'],
		['equalateral', 'equilateral'],
		['cauchy schwartz', 'cauchy schwarz'],
		['circumcirle', 'circumcircle'],
		['probabilty', 'probability'],
		['polynominal', 'polynomial'],
		['divisable', 'divisible'],
		['quadrilatral', 'quadrilateral'],
		['hexegon', 'hexagon'],
		['intergers', 'integers']
	])('%s → %s', (typed, meant) => {
		expect(right(typed)).toBe(meant);
	});

	it('leaves words that are right', () => {
		for (const query of ['circle', 'points on lines', 'colour', 'x^2+y^2', 'knights and knaves']) {
			expect(right(query), query).toBeNull();
		}
	});
});

describe('did you mean', () => {
	const correct = createSpelling([['isosceles', 'geometry']]);
	const finding = (total: number) => async () => total;

	it('asks where the right spelling finds many more', async () => {
		expect(await didYouMean({ q: 'isoceles' }, 0, correct, finding(3))).toEqual({
			q: 'isosceles',
			total: 3
		});
		expect(await didYouMean({ q: 'isoceles' }, 23, correct, finding(1500))).toEqual({
			q: 'isosceles',
			total: 1500
		});
	});

	it('does not where it finds nothing or hardly more, or enough was found', async () => {
		expect(await didYouMean({ q: 'isoceles' }, 0, correct, finding(0))).toBeNull();
		expect(await didYouMean({ q: 'isoceles' }, 20, correct, finding(100))).toBeNull();
		expect(await didYouMean({ q: 'isoceles' }, 400, correct, finding(9000))).toBeNull();
		expect(await didYouMean({ q: 'isosceles' }, 0, correct, finding(9000))).toBeNull();
		expect(await didYouMean({}, 0, correct, finding(9000))).toBeNull();
	});
});
