import { expect, it } from 'vitest';
import { judgeHref } from './judge.ts';

const placed = (slug: string, contest: string | null) => ({
	slug,
	competition: { slug: 'c', shortName: 'C' },
	organisation: null,
	contest: contest === null ? null : { slug: contest, name: contest, year: null, paper: null },
	label: null,
	printedLabel: null,
	ordinal: null,
	sourceUrl: null
});

it('leads to the page of the same problem', () => {
	const numbered = { slug: 'imo-2019-3', appearance: placed('imo-2019-3', 'imo-2019') };
	expect(judgeHref(numbered)).toBe('https://judge.volympiad.org/problems/imo-2019-3');
});

it('leads there for a problem with a letter in its number, and for one that has only a code', () => {
	const lettered = { slug: 'isl-1995-n4', appearance: placed('isl-1995-n4', 'isl-1995') };
	expect(judgeHref(lettered)).toBe('https://judge.volympiad.org/problems/isl-1995-n4');
	const coded = { slug: '7zag58sf82ns', appearance: placed('7zag58sf82ns', 'pen-1') };
	expect(judgeHref(coded)).toBe('https://judge.volympiad.org/problems/7zag58sf82ns');
});

it('says which paper it was read in where the problem is named after another one', () => {
	const shared = { slug: 'amc12-2018-a-1', appearance: placed('amc10-2018-a-2', 'amc10-2018-a') };
	expect(judgeHref(shared)).toBe(
		'https://judge.volympiad.org/problems/amc12-2018-a-1?paper=amc10-2018-a'
	);
});
