import { expect, it } from 'vitest';
import { fullNameBelow, shortNameBeside } from './competition-names.ts';

const contest = (name: string, shortName: string) => ({ name, shortName });
const aime = contest('American Invitational Mathematics Examination', 'AIME');
const china = contest('China Mathematical Olympiad', 'China MO');
const beijing = contest(
	'Beijing Middle School Students Mathematics Competition',
	'Beijing Math Competition'
);
const croatian = contest('Croatian Mathematics Competition', 'Croatian Math Competition');
const selection = contest('China Team Selection Test for the IMO', 'China TST');

// was: "Croatian Mathematics Competition Croatian Math Competition" in a list of contests
it('says a short name in a list only where it is another one', () => {
	expect([aime, selection].map(shortNameBeside)).toEqual(['AIME', 'China TST']);
	expect([china, beijing, croatian, contest('ASDAN', 'ASDAN')].map(shortNameBeside)).toEqual([
		null,
		null,
		null,
		null
	]);
});

it('says the full name below the short one where it says more', () => {
	expect([aime, china, beijing].map(fullNameBelow)).toEqual([aime.name, china.name, beijing.name]);
	expect([croatian, contest('Baltic Way', 'Baltic Way')].map(fullNameBelow)).toEqual([
		undefined,
		undefined
	]);
});
