import { expect, it } from 'vitest';
import { seemsContest } from './unknown-contest.ts';

it.each([
	'Japan MO 2010',
	'Canadian Mathematical Olympiad 1995',
	'Canadian Mathematical Olympiad',
	'lusophon mo',
	'2010 japan mo problem 3',
	'2003 olimpiada matemática',
	'Dutch math contest',
	'Olimpíada Cearense 2004',
	'Lusophon Mathematical Olympiad 2018 #2'
])('%s seems to be a contest', (query) => {
	expect(seemsContest(query)).toBe(true);
});
it.each([
	// no year, or no contest
	'geometry olympiad',
	'MO',
	'cyclic quadrilateral 2010',
	'hard mathematical olympiad inequality',
	'eight teams play in a championship',
	'a tournament of 2010 players',
	'olympiad problems',
	'1000 lockers students toggle',
	'round robin tournament 2019 players',
	'5555^2222+2222^5555 divisible by 7',
	'in a contest with 2015 students every two of them solved a common problem'
])('%s does not', (query) => {
	expect(seemsContest(query)).toBe(false);
});
