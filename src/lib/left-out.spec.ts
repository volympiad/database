import { expect, it } from 'vitest';
import { leftOutContest } from './left-out.ts';

// was: "No problems found. Try fewer words." to one word, the name of a contest every school coach knows
it('knows a contest that is left out by its name, with a year or without', () => {
	for (const [words, name] of [
		['mathcounts', 'MATHCOUNTS'],
		['MathCounts 2019', 'MATHCOUNTS'],
		['2019 math counts state sprint', 'MATHCOUNTS'],
		['canadian math olympiad 1990', 'The Canadian Mathematical Olympiad'],
		['Canada MO', 'The Canadian Mathematical Olympiad'],
		['australian mathematics olympiad', 'The Australian Mathematical Olympiad'],
		['japanese maths olympiad', 'The Japan Mathematical Olympiad'],
		['math prize for girls', 'Math Prize for Girls']
	]) {
		expect(leftOutContest(words), words).toBe(name);
	}
});

it('takes no other words for one', () => {
	for (const words of [
		'',
		'2019',
		'math',
		'canadian',
		'austrian mo',
		'a prize for girls',
		'comet'
	]) {
		expect(leftOutContest(words), words).toBeNull();
	}
});
