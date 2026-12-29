import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import type { CompetitionGroup } from '#lib/vodb-model.ts';
import Page from './+page.svelte';

const groupOf = (country: string | null, slug: string, problemCount = 50): CompetitionGroup => ({
	country,
	organisation: null,
	competitions: [
		{
			id: slug,
			organisationId: null,
			slug,
			name: `Contest ${slug}`,
			shortName: slug,
			aliases: [],
			contestCount: 1,
			problemCount,
			firstYear: 2000,
			lastYear: 2000
		}
	]
});

const pageOf = (groups: CompetitionGroup[], query = ''): string =>
	render(Page, { props: { data: { groups, query }, params: {}, form: null } }).body;
const slugsIn = (html: string) =>
	[...html.matchAll(/href="\/competition\/([^"]+)"/g)].map(([, slug]) => slug);
const GROUPS = [groupOf('SU', 'c'), groupOf('US', 'aime'), groupOf(null, 'imo')];

it('begins with the contests people look for, best known first', () => {
	const [popular, countries] = pageOf(GROUPS).split('>By country<');
	expect(slugsIn(popular)).toEqual(['imo', 'aime']);
	// and they are in the list of their country as well
	expect(slugsIn(countries)).toEqual(['imo', 'c', 'aime']);
	// was: a bare number, of problems here and of contests in the lines below
	expect(popular).toContain('50 problems');
	expect(pageOf([groupOf('US', 'b')])).not.toContain('Popular');
});

// was: 41,000 px of contests under eighty headings
it('folds every country behind a line with its name and the number of its contests', () => {
	const lines = pageOf(GROUPS).split('data-testid="country"').slice(1);
	expect(lines.map((line) => /<h3[^>]*>([^<]*)</.exec(line)![1])).toEqual([
		'International and other',
		'Soviet Union',
		'United States'
	]);
	for (const line of lines) expect(line).toMatch(/>\s*1 contest\s*</);
	expect(pageOf(GROUPS)).not.toMatch(/<details[^>]* open/);
});

it('lists what was looked for with its country, years and size, and nothing else', () => {
	const found = pageOf(GROUPS, 'aime');
	expect(slugsIn(found)).toEqual(['aime']);
	expect(found).toContain('United States · 2000 · 50 problems');
	expect(found).toMatch(/data-testid="competition-count"[^>]*>1 contest</);
	expect(found).not.toContain('Popular');
	expect(pageOf(GROUPS, 'imo')).toMatch(/>2000 · 50 problems</);
});

it('leads on to the problems when no contest goes by that name', () => {
	const none = pageOf(GROUPS, 'xyz');
	expect(none).toContain('No contests found');
	expect(none).toContain('href="/search?q=xyz"');
});
