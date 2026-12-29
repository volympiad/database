/**
 * What a query finds among the rows of the fixture: `vodb.found_problems()` of `../data/schema/v2.sql` in
 * memory. That function says what is worth how much; `contract.ts` holds both to it.
 */
import type { Appearance, LanguageCode } from '../../vodb-model.ts';
import { inYears } from './browse-order.ts';
import type { FixtureIndex, Row } from './fixture-index.ts';
import { formulaFinder, formulaKey, formulasOf } from './formula-key.ts';
import type { LibraryQuery } from './library-query.ts';
import { labelKey, PLACE_STEP } from './place-names.ts';
import type { QueryTerm } from './query-terms.ts';

/** A text as it is searched. */
export interface SearchedText {
	language: LanguageCode;
	isOriginal: boolean;
	words: string;
	formulas: string;
}

/** The words and numbers of a text in small letters, each between spaces. `\sin` is the word "sin". */
export const wordsIn = (text: string): string =>
	` ${
		text
			.toLowerCase()
			.match(/\p{L}+|\p{N}+(?:[.,]\p{N}+)*/gu)
			?.join(' ') ?? ''
	} `;

export const searchedText = (
	{ language, source }: { language: LanguageCode; source: string },
	isOriginal: boolean
): SearchedText => ({ language, isOriginal, words: wordsIn(source), formulas: formulasOf(source) });

export interface Found {
	relevance: number;
	/** Of the text that has the words; `null` for a problem found by its name. */
	language: LanguageCode | null;
	/** The place that was named. */
	place: Appearance | null;
}

export interface FoundRows {
	rows: Map<Row, Found>;
	/** Whether none has all that was asked for, and these are those with most of it. */
	isClosest: boolean;
}

const NAMED_BY_ADDRESS = 2e9;
/** Each is worth more than all those after it together, and the words themselves less than any. */
const POINTS = {
	readable: 2000,
	original: 1000,
	formula: 400,
	phrase: 200,
	words: 100,
	all: 40,
	known: 20,
	rated: 10
};
/** A long text that repeats a word is not more about it than a short one. */
const MAX_COUNTED = 5;
/** A word of one text in so many tells as much as a word can: one rare word is not worth all the others. */
const RAREST = 1000;
/** A formula of fewer texts is found without the words beside it. */
const OWN_FORMULA = 100;

/** What a term is in the words of a text; none for one of punctuation alone. */
function needlesOf(term: QueryTerm): { all: string[] } | { any: string[] } {
	if (term.kind === 'word') return { any: term.spellings.map((spelling) => ` ${spelling}`) };
	const body = wordsIn(term.body);
	if (term.kind === 'phrase') return { all: [body] };
	return { all: body.split(' ').flatMap((word) => (word === '' ? [] : ` ${word} `)) };
}

interface Asked {
	/** Whether it is a number, or a letter or two, which alone make no text a close one. */
	isNumber: boolean;
	/** Whether the words have the term, or the formulas do. */
	isIn(words: string, formulas: string): boolean;
	/** The same, but not where it only begins a word. */
	isWholeIn(words: string, formulas: string): boolean;
	isFormula: boolean;
	isFormulaOf(formulas: string): boolean;
	countIn(words: string): number;
}

function askedOf(term: QueryTerm): Asked[] {
	const needles = needlesOf(term);
	const list = 'any' in needles ? needles.any : needles.all;
	if (list.every((needle) => needle.trim() === '')) return [];
	const key = term.kind === 'formula' ? formulaKey(term.body) : '';
	const isFormulaOf = key.length > 2 ? formulaFinder(key) : () => false;
	const isIn = (words: string, formulas: string) =>
		isFormulaOf(formulas) ||
		('any' in needles
			? list.some((needle) => words.includes(needle))
			: list.every((needle) => words.includes(needle)));
	return [
		{
			isNumber: term.kind === 'exact',
			isFormula: key.length > 2,
			isFormulaOf,
			isIn,
			isWholeIn: (words, formulas) =>
				'any' in needles
					? list.some((needle) => words.includes(`${needle} `))
					: isIn(words, formulas),
			countIn: (words) =>
				list.reduce((sum, needle) => sum + words.split(needle, MAX_COUNTED + 1).length - 1, 0)
		}
	];
}

/** Below 1: how often the terms are in the words. */
const densityOf = (terms: Asked[], words: string): number =>
	terms.reduce((sum, term) => sum + Math.min(term.countIn(words), MAX_COUNTED), 0) /
	(MAX_COUNTED * terms.length + 1);

const better = (a: Found | undefined, b: Found): Found => (a && a.relevance >= b.relevance ? a : b);

export function findRows(
	rows: Row[],
	{ entryBySlug, placeOrders }: Pick<FixtureIndex, 'entryBySlug' | 'placeOrders'>,
	query: LibraryQuery
): FoundRows {
	const addressed = entryBySlug.get(query.address)?.row;
	const terms = query.terms.flatMap(askedOf);
	const readable = new Set(query.readable);
	const known = new Set(query.known);
	const found = new Map<Row, Found>();
	const add = (row: Row, entry: Found) => found.set(row, better(found.get(row), entry));

	const standingOf = ({ appearances, problem }: Row) =>
		(appearances.some(({ competition, label }) => label !== null && known.has(competition.slug))
			? POINTS.known
			: 0) + (problem.difficulty === null ? 0 : POINTS.rated);
	const years = { yearFrom: query.yearFrom ?? undefined, yearTo: query.yearTo ?? undefined };
	const texts = (terms.length === 0 ? [] : rows).flatMap((row) =>
		row.texts
			.filter(({ language }) => query.language === null || language === query.language)
			.map((text) => ({ row, ...text }))
	);

	if (addressed) add(addressed, { relevance: NAMED_BY_ADDRESS, language: null, place: null });
	const addPlaces = (places: LibraryQuery['places']) => {
		for (const { kind, slug, label, relevance } of places) {
			for (const row of rows) {
				for (const place of row.appearances) {
					const { competition, contest } = place;
					if ((kind === 'paper' ? contest?.slug : competition.slug) !== slug) continue;
					if (label !== null && (place.label === null || labelKey(place.label) !== label)) continue;
					if (!inYears(contest?.year ?? null, years)) continue;
					const [newest] = placeOrders.get(place)!;
					const position =
						kind === 'paper' ? Math.min(place.ordinal ?? Infinity, PLACE_STEP - 1) : newest / 1e5;
					add(row, { relevance: relevance - position, language: null, place });
				}
			}
		}
	};
	addPlaces(query.places);

	const typed = wordsIn(query.text);
	const formulaTerms = terms.filter(({ isFormula }) => isFormula);
	const hasFormula = (formulas: string) =>
		formulaTerms.length > 0 && formulaTerms.every(({ isFormulaOf }) => isFormulaOf(formulas));
	const isOwn = texts.filter(({ formulas }) => hasFormula(formulas)).length < OWN_FORMULA;
	const complete = new Set<Row>();
	for (const { row, language, isOriginal, words, formulas } of texts) {
		const hasAll = terms.every(({ isIn }) => isIn(words + row.titles, formulas));
		if (!hasAll && !(isOwn && hasFormula(formulas))) continue;
		if (hasAll) complete.add(row);
		const relevance =
			(readable.has(language) ? POINTS.readable : isOriginal ? POINTS.original : 0) +
			(hasFormula(formulas) ? POINTS.formula : 0) +
			(typed.trim().includes(' ') && words.includes(typed) ? POINTS.phrase : 0) +
			(terms.every(({ isWholeIn }) => isWholeIn(words, formulas)) ? POINTS.words : 0) +
			(hasAll ? POINTS.all : 0) +
			standingOf(row) +
			densityOf(terms, words);
		add(row, { relevance, language, place: null });
	}
	if (found.size > 0) {
		const isNamed = [...found.values()].some(({ language }) => language === null);
		return { rows: found, isClosest: !isNamed && complete.size === 0 };
	}

	const papers = query.places.filter(({ kind, relevance }) => kind === 'paper' && relevance > 0);
	addPlaces(papers.map((paper) => ({ ...paper, label: null })));
	if (found.size > 0 || terms.length < 2) return { rows: found, isClosest: found.size > 0 };

	const weights = terms.map(({ isIn }) => {
		const count = texts.filter(({ row, words, formulas }) =>
			isIn(words + row.titles, formulas)
		).length;
		return count === 0 ? 0 : Math.log(Math.min(texts.length / count, RAREST));
	});
	const all = weights.reduce((sum, weight) => sum + weight, 0);
	// half of the words, or all that are in any text
	const enough = Math.min(
		Math.floor((terms.length + 1) / 2),
		weights.filter((weight) => weight > 0).length
	);
	for (const isForReaders of [true, false]) {
		for (const { row, language, words, formulas } of texts) {
			if (readable.has(language) !== isForReaders) continue;
			const has = terms.map(({ isIn }) => isIn(words + row.titles, formulas));
			const share = weights.reduce((sum, weight, at) => sum + (has[at] ? weight : 0), 0) / all;
			if (has.filter(Boolean).length < enough || !(share >= 0.5)) continue;
			if (terms.every(({ isNumber }, at) => isNumber || !has[at])) continue;
			const relevance =
				100 * Math.round(100 * share) +
				(hasFormula(formulas) ? 1000 : 0) +
				standingOf(row) +
				densityOf(terms, words);
			add(row, { relevance, language, place: null });
		}
		if (found.size > 0) break;
	}
	return { rows: found, isClosest: found.size > 0 };
}
