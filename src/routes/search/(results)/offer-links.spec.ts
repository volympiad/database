import { expect, it } from 'vitest';
import type { Offer, ProblemFilters } from '#lib/vodb-model.ts';
import { offerLinks } from './offer-links.ts';

/** The one link of an offer. */
const offerLink = (offer: Offer, filters: ProblemFilters) => offerLinks([offer], filters).near[0];

it('leads to the paper or the contest, and says how much is there', () => {
	const paper = { kind: 'paper', slug: 'aime-2020-i', name: '2020 AIME I', fullCount: 15 } as const;
	expect(offerLink({ ...paper, problemCount: 15 }, {})).toEqual({
		href: '/contest/aime-2020-i',
		name: '2020 AIME I',
		what: 'all 15 problems'
	});
	// was: "all 12 problems" of a contest that had fifteen
	expect(offerLink({ ...paper, problemCount: 12 }, {}).what).toBe('12 of 15 problems');
	expect(offerLink({ ...paper, problemCount: 12, fullCount: null }, {}).what).toBe(
		'all 12 problems'
	);
	expect(offerLink({ ...paper, problemCount: 1, fullCount: null }, {}).what).toBe('1 problem');
	expect(
		offerLink({ kind: 'competition', slug: 'aime', name: 'AIME', paperCount: 71 }, {})
	).toEqual({ href: '/competition/aime', name: 'AIME', what: 'all years' });
});

it('puts a topic in the place of the word, beside what was chosen', () => {
	const circles = {
		kind: 'topic',
		slug: 'geometry/circles',
		name: 'Circles',
		problemCount: 4204
	} as const;
	expect(offerLink(circles, { q: 'circle' })).toEqual({
		href: '/search?topic=geometry%2Fcircles',
		name: 'Circles',
		what: 'all 4,204 problems',
		topic: 'geometry/circles'
	});
	const beside = { q: 'circle', competitions: ['usamo'], topics: ['algebra'] };
	expect(offerLink(circles, beside)).toMatchObject({
		href: '/search?competition=usamo&topic=algebra&topic=geometry%2Fcircles&topics=all',
		// the number is of the whole library
		what: 'only this topic'
	});
});

it('leads to a year with many papers on the page of its contest', () => {
	const year = { kind: 'year', slug: 'hmmt-feb', year: 2020, name: 'HMMT February 2020' } as const;
	expect(offerLink({ ...year, paperCount: 5 }, {})).toEqual({
		href: '/competition/hmmt-feb#year-2020',
		name: 'HMMT February 2020',
		what: 'all problems'
	});
});

it('keeps the contests of a like name apart', () => {
	const offers: Offer[] = [
		{ kind: 'competition', slug: 'hmmt-feb', name: 'HMMT February', paperCount: 130 },
		{ kind: 'namesake', slug: 'hmmt-nov', name: 'HMMT November', search: { q: 'HMMT November' } }
	];
	const { near, others } = offerLinks(offers, { competitions: ['hmmt-feb'] });
	expect(near.map(({ name }) => name)).toEqual(['HMMT February']);
	expect(others).toEqual([{ href: '/search?q=HMMT+November', name: 'HMMT November' }]);
});
