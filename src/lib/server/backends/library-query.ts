/**
 * What the library is asked for a query: the places it names, and the terms its texts must hold. Every reader of
 * the library asks with this one, and `vodb.found_problems()` answers it (../data/schema/v2.sql says how). Pure.
 */
import { normaliseSlug } from './browse-order.ts';
import { namesPlace, type MeantPlace, type MeantPlaces } from './place-names.ts';
import { queryTerms, type QueryTerm } from './query-terms.ts';

export interface LibraryQuery {
	/** As it was typed: its words one after the other are worth more than apart. */
	text: string;
	/** All of them must be there; where nothing has them all, the problems with most are the closest. */
	terms: QueryTerm[];
	/** The best first. */
	places: Pick<MeantPlace, 'kind' | 'slug' | 'label' | 'relevance'>[];
	/** The slug or code a problem would have that is called as the whole query. */
	address: string;
	/** Languages the asker reads: their texts come first. */
	readable: readonly string[];
	/** The one language to look in, as stored. */
	language: string | null;
	/** Slugs of contests whose problems come first among equals. */
	known: readonly string[];
	/** What a place that is named must be of. */
	yearFrom: number | null;
	yearTo: number | null;
}

export function libraryQuery(
	query: string,
	meant: MeantPlaces,
	others: Pick<LibraryQuery, 'readable' | 'known'> &
		Partial<Pick<LibraryQuery, 'language' | 'yearFrom' | 'yearTo'>>
): LibraryQuery {
	// Postgres takes neither half a character nor a NUL
	const typed = query.toWellFormed().replaceAll('\0', ' ');
	return {
		text: typed.replaceAll('"', ' '),
		terms: namesPlace(meant) ? [] : queryTerms(typed),
		places: meant.places.map(({ kind, slug, label, relevance }) => ({
			kind,
			slug,
			label,
			relevance
		})),
		address: normaliseSlug(typed),
		language: null,
		yearFrom: null,
		yearTo: null,
		...others
	};
}
