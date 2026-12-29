/** The offers of a search as the links a reader sees: "2020 AIME I: all 15 problems". Pure. */
import { paperSize, plural, yearId } from '#lib/labels.ts';
import { searchHref } from '#lib/search-params.ts';
import type { Offer, ProblemFilters } from '#lib/vodb-model.ts';

export interface OfferLink {
	href: string;
	name: string;
	what: string;
	/** Slug of the topic, if it is one: its subject has a shape. */
	topic?: string;
}

/** Something else that the query may have meant: a contest of a like name, or a number and not a year. */
export interface MeaningLink {
	href: string;
	name: string;
}

export interface OfferLinks {
	near: OfferLink[];
	others: MeaningLink[];
}

/** `filters` are those of the search, with what its words were read as. */
export const offerLinks = (offers: Offer[], filters: ProblemFilters): OfferLinks => ({
	near: offers.flatMap((offer) => ('search' in offer ? [] : offerLink(offer, filters))),
	others: offers.flatMap((offer) =>
		'search' in offer ? { href: searchHref({ filters: offer.search }), name: offer.name } : []
	)
});

/** "all 15 problems", "1 problem". */
const all = (count: number) => (count > 1 ? 'all ' : '') + plural(count, 'problem');

/** The same, but "15 of 25 problems" for a paper that is not all there. */
function allOfPaper(paper: Extract<Offer, { kind: 'paper' }>): string {
	const size = paperSize({ ...paper, isPaper: true });
	return size === plural(paper.problemCount, 'problem') ? all(paper.problemCount) : size;
}

function offerLink(
	offer: Exclude<Offer, { search: ProblemFilters }>,
	filters: ProblemFilters
): OfferLink {
	switch (offer.kind) {
		case 'paper':
			return {
				href: `/contest/${offer.slug}`,
				name: offer.name,
				what: allOfPaper(offer)
			};
		case 'competition':
			return {
				href: `/competition/${offer.slug}`,
				name: offer.name,
				what: 'all years'
			};
		case 'year':
			return {
				href: `/competition/${offer.slug}#${yearId(offer.year)}`,
				name: offer.name,
				what: 'all problems'
			};
		case 'topic': {
			// the word that is near to its name goes, and what was chosen beside it stays
			const { q: _, sort: __, ...chosen } = filters;
			const topics = [...(chosen.topics ?? []), offer.slug].sort();
			const isAlone = Object.keys(chosen).length === 0;
			return {
				href: searchHref({ filters: { ...chosen, topics, everyTopic: topics.length > 1 } }),
				name: offer.name,
				what: isAlone ? all(offer.problemCount) : 'only this topic',
				topic: offer.slug
			};
		}
	}
}
