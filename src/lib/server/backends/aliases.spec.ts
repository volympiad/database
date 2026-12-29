import { expect, it } from 'vitest';
import { codesOf, isTypedName } from './aliases.ts';

it('knows a name from the spelling of a data set', () => {
	for (const name of [
		'ISL',
		'British Mathematical Olympiad',
		'Kürschák',
		"Tournoi d'été",
		'AMC 8'
	]) {
		expect(isTypedName(name), name).toBe(true);
	}
	for (const spelling of ['amc/8', 'imo_shortlist', 'olympiads.csv', '2003 AMC 10B', '12']) {
		expect(isTypedName(spelling), spelling).toBe(false);
	}
});

// was: nothing found for "ARMO 2007"
it('takes the code behind a country where it means one contest', () => {
	const aliases = [
		['RUS-MO', 'russia|ARMO'],
		['CHN-Western-MO', 'china|CWMO'],
		['RUS-Euler', 'russia|Euler'],
		['BGR-TST', 'bulgaria|IMO-TST'],
		['BLR-TST', 'belarus|IMO-TST'],
		['BGR-MO', 'romania|BMO|bulgarian-mo'],
		['ISL', 'imo|IMO'],
		['USAMO', 'omnimath | tag=usamo'],
		['APMO', 'north-macedonia|APMO']
	].map(([contest, alias]) => ({ contest: contest!, alias: alias! }));
	const known = [
		{ contest: 'IMO', name: 'IMO' },
		{ contest: 'APMO', name: 'APMO' }
	];
	expect(codesOf(aliases, known)).toEqual([
		{ contest: 'RUS-MO', name: 'ARMO' },
		{ contest: 'CHN-Western-MO', name: 'CWMO' }
	]);
});
