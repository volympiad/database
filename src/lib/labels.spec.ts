import { describe, expect, it } from 'vitest';
import {
	bareNumber,
	countryName,
	directionOf,
	editionLabel,
	editionName,
	formatDate,
	languageName,
	paperSize,
	sharedSeason,
	titleWithin,
	unbroken
} from './labels.ts';

describe('editionLabel', () => {
	it('gives the year and the paper', () => {
		expect(editionLabel({ year: 2018, paper: 'A' })).toBe('2018 A');
		expect(editionLabel({ year: 2020, paper: null })).toBe('2020');
		expect(editionLabel({ year: null, paper: 'Round 1' })).toBe('Round 1');
	});

	// was: "1999 1998/99"
	it('names a season once', () => {
		expect(editionLabel({ year: 1999, paper: '1998/99' })).toBe('1998/99');
		expect(editionLabel({ year: 2006, paper: '2005/2006 Final' })).toBe('2005/2006 Final');
	});
});

describe('paperSize', () => {
	const sizeOf = (problemCount: number, fullCount: number | null, isPaper = true) =>
		paperSize({ problemCount, fullCount, isPaper });

	it('says how many problems are missing from a contest', () => {
		expect(sizeOf(15, 25)).toBe('15 of 25 problems');
		expect(sizeOf(25, 25)).toBe('25 problems');
		expect(sizeOf(15, null)).toBe('15 problems');
	});

	it('is the number of those held where they are more, or are no contest', () => {
		expect(sizeOf(28, 23)).toBe('28 problems');
		expect(sizeOf(3, 40, false)).toBe('3 problems');
	});
});

it('editionName is the season of a contest that goes by seasons', () => {
	const nameOf = (year: number | null, paper: string | null) => editionName({ year, paper });
	expect(nameOf(2027, '2026/27 Round 1')).toBe('2026/27');
	expect(nameOf(2027, '2026/27')).toBe('2026/27');
	expect(nameOf(2020, 'I')).toBe('2020');
	expect(nameOf(null, 'Round 1')).toBe('');
});

// was: "21 September 2020" on a site in American English
it('formatDate writes a date the American way, whatever the time zone', () => {
	expect(formatDate('2020-09-21')).toBe('September 21, 2020');
});

it('sharedSeason is what every paper of a year begins with', () => {
	expect(sharedSeason(['2025/26 City', '2025/26 County'])).toBe('2025/26');
	expect(sharedSeason(['2005/2006 Final'])).toBe('2005/2006');
	expect(sharedSeason(['2025/26 City', '2024/25 Final'])).toBeNull();
	expect(sharedSeason(['2025/26 City', null])).toBeNull();
	expect(sharedSeason(['2025/26'])).toBeNull();
	expect(sharedSeason(['A', 'B'])).toBeNull();
});

// was: "Also in root"
it('languageName has words for a language that nobody could name', () => {
	expect(languageName('de')).toBe('German');
	expect(languageName('und')).toBe('another language');
});

// was: Germany, Russia and Serbia twice in the list of countries
it('countryName tells a former country from its successor', () => {
	expect(['DD', 'DE'].map(countryName)).toEqual(['East Germany', 'Germany']);
	expect(['SU', 'RU'].map(countryName)).toEqual(['Soviet Union', 'Russia']);
	expect(['YU', 'RS'].map(countryName)).toEqual(['Yugoslavia', 'Serbia']);
	expect(countryName(null)).toBe('International');
});

it('directionOf knows the languages written from right to left', () => {
	expect(['ar', 'ar-EG', 'fa', 'he', 'ur'].map(directionOf)).toEqual(Array(5).fill('rtl'));
	expect(['en', 'ru', 'zh-Hans', 'und'].map(directionOf)).toEqual(Array(4).fill('ltr'));
});

it('bareNumber is the number where the mark says nothing else, and we have none', () => {
	for (const printedLabel of ['6', '6.', 'p6', 'P 6', '#6', 'Problem 6']) {
		expect(bareNumber({ label: null, printedLabel })).toBe('6');
	}
	expect(bareNumber({ label: null, printedLabel: 'Geometry 6' })).toBeNull();
	expect(bareNumber({ label: null, printedLabel: null })).toBeNull();
	expect(bareNumber({ label: '3', printedLabel: 'p6' })).toBeNull();
});

it('titleWithin is what a title says beyond the name of the paper', () => {
	expect(titleWithin('IMO 1988', 'IMO 1988 Problem 6')).toBe('Problem 6');
	expect(titleWithin('2018 AMC 10A', '2018 AMC 10A Problem 8')).toBe('Problem 8');
	expect(titleWithin('HMMT 2020', 'HMMT 2020, Guts Round 7')).toBe('Guts Round 7');
	expect(titleWithin('IMO 1988', 'IMO 1988')).toBe('');
});

it('unbroken keeps a number on the line of its word, and lets a line end before a year', () => {
	expect(unbroken('IMO 1988 Problem 6')).toBe('IMO 1988 Problem\u00a06');
	expect(unbroken('2021 Fall AMC 10A Problem 8')).toBe('2021 Fall AMC\u00a010A Problem\u00a08');
	expect(unbroken('British MO 1998/99 Round 1')).toBe('British MO 1998/99 Round\u00a01');
	expect(unbroken('GDR MO 1967/68 Problem 070921')).toBe('GDR MO 1967/68 Problem\u00a0070921');
	expect(unbroken('IMO 1999')).toBe('IMO 1999');
});
