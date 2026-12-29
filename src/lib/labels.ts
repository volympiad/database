/** Human wording for values of the data model. Pure, usable on both sides. */
import { ANSWER_KINDS, type AnswerKind } from './catalogue/answer-types.ts';
import { seasonOf, withoutSeason } from './season.ts';
import type {
	Appearance,
	ContestRef,
	ContestSummary,
	LanguageCode,
	Licence,
	LicenceLayer,
	SortKey
} from './vodb-model.ts';

export const answerKindName = (kind: AnswerKind): string =>
	ANSWER_KINDS.find((entry) => entry.kind === kind)!.name;

export const SORT_LABELS: Record<SortKey, string> = {
	relevance: 'Best match',
	known: 'Popular contests',
	newest: 'Newest',
	oldest: 'Oldest',
	easiest: 'Easiest',
	hardest: 'Hardest'
};

const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

/** The code of a text whose language nobody could name; the browser calls it "root". */
const UNKNOWN_LANGUAGE = 'und';

/** The languages that a list offers, of those of all texts. */
export const languagesToOffer = (codes: string[]): string[] =>
	[...new Set(codes.map((code) => code.toLowerCase()))]
		.filter((code) => code !== UNKNOWN_LANGUAGE)
		.sort();

export function languageName(code: string): string {
	if (code === UNKNOWN_LANGUAGE) return 'another language';
	try {
		return languageNames.of(code) ?? code;
	} catch {
		return code;
	}
}

/** Countries of old contests. `Intl` answers with one of the countries that came after. */
const FORMER_COUNTRIES = new Map([
	['CS', 'Czechoslovakia'],
	['DD', 'East Germany'],
	['SU', 'Soviet Union'],
	['YU', 'Yugoslavia']
]);

/** Country name for an ISO code; `null` (an international body) reads "International". */
export function countryName(code: string | null): string {
	if (!code) return 'International';
	try {
		return FORMER_COUNTRIES.get(code) ?? regionNames.of(code) ?? code;
	} catch {
		return code;
	}
}

/** What the edition of a paper is called: its season, "2026/27", where the paper is named after one, else its year. */
export const editionName = ({ year, paper }: Pick<ContestRef, 'year' | 'paper'>): string =>
	seasonOf(paper) ?? String(year ?? '');

/**
 * A paper within its competition: "2018 A", or the year alone when the edition has one paper. An
 * edition that is named after a season is called by that, "1998/99", and not by its year as well.
 */
export const editionLabel = ({ year, paper }: Pick<ContestRef, 'year' | 'paper'>): string =>
	[seasonOf(paper) ? null : year, paper].filter(Boolean).join(' ');

/** Where the page of a competition has the papers of a year. */
export const yearId = (year: number | null): string => (year === null ? 'undated' : `year-${year}`);

/**
 * The season all of these papers are named after, "2025/26", which then need not be said with each;
 * `null` where they differ or a paper has no other name.
 */
export function sharedSeason(papers: (string | null)[]): string | null {
	const seasons = new Set(papers.map((paper) => (withoutSeason(paper) ? seasonOf(paper) : null)));
	const [season] = seasons;
	return seasons.size === 1 && season ? season : null;
}

/** A problem at its place, below the name of the paper. No line ends before its number. */
export const problemLabel = (label: string): string => `Problem\u00a0${label}`;

/** What the title of a problem says beyond the name of its paper: "Problem 7", or nothing. */
export const titleWithin = (paper: string, title: string): string =>
	title.startsWith(paper) ? title.slice(paper.length).replace(/^,? /, '') : '';

/** A title for a heading. No line ends before a number that is not a year: "AMC 12A", "Round 2", "Problem 8". */
export const unbroken = (title: string): string =>
	title.replace(/(?<=\p{L}) (?=\d)(?!\d{4}\b)/gu, '\u00a0');

/** A mark that is only a number: "6", "p6", "6.", "Problem 6". */
const BARE_NUMBER = /^(?:problem\s*|[p#])?\s*(\d+)\.?$/i;

type Marked = Pick<Appearance, 'label' | 'printedLabel'>;

/** The number that is all the source says of a problem we have no number for. It may not be ours. */
export const bareNumber = ({ label, printedLabel }: Marked): string | null =>
	(label === null && printedLabel !== null && BARE_NUMBER.exec(printedLabel)?.[1]) || null;

const LICENCE_OF: Record<LicenceLayer, string> = {
	holder: 'the rights holder',
	intermediary: 'the transcription',
	copy: 'the data set'
};

const LICENCE_NAMES = new Map([
	['CC0-1.0', 'CC0 1.0'],
	['MIT', 'MIT License'],
	['Apache-2.0', 'Apache License 2.0']
]);

/** A licence by the name it goes by, of its SPDX identifier: "CC BY-NC 4.0" of "CC-BY-NC-4.0". */
export const licenceName = (identifier: string): string =>
	LICENCE_NAMES.get(identifier) ?? identifier.replace(/^CC-(BY[A-Z-]*)-(\d\.\d)$/, 'CC $1 $2');

/** Whose a stated licence is: "CC BY 4.0 (the data set)". */
export const licenceOwner = ({ layer }: Pick<Licence, 'layer'>): string => LICENCE_OF[layer];

/** Scripts written from right to left, by the language subtag. */
const RIGHT_TO_LEFT = new Set(['ar', 'ckb', 'fa', 'he', 'ps', 'ug', 'ur', 'yi']);

/** The direction text in this language runs in. */
export const directionOf = (language: LanguageCode): 'ltr' | 'rtl' =>
	RIGHT_TO_LEFT.has(language.split('-')[0].toLowerCase()) ? 'rtl' : 'ltr';

const longDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });
/** "September 21, 2020", from an ISO date. */
export const formatDate = (isoDate: string): string => longDate.format(new Date(isoDate));

export const formatDifficulty = (difficulty: number): string => difficulty.toFixed(1);

const count = new Intl.NumberFormat('en');
export const formatCount = (value: number) => count.format(value);

/** "1 problem", "25 problems". */
export function plural(value: number, singular: string, pluralForm = `${singular}s`): string {
	return `${formatCount(value)} ${value === 1 ? singular : pluralForm}`;
}

/** "25 problems", or "15 of 25 problems" where a contest had more than are held. */
export function paperSize({
	problemCount,
	fullCount,
	isPaper
}: Pick<ContestSummary, 'problemCount' | 'fullCount' | 'isPaper'>): string {
	const isPartial = isPaper && fullCount !== null && problemCount < fullCount;
	return isPartial
		? `${formatCount(problemCount)} of ${plural(fullCount, 'problem')}`
		: plural(problemCount, 'problem');
}

/** "2000–2024", or a single year. */
export function yearRange(first: number | string | null, last: number | string | null): string {
	if (first === null || last === null) return '';
	return first === last ? String(first) : `${first}–${last}`;
}
