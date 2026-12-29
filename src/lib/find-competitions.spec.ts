import { describe, expect, it } from 'vitest';
import { byCountry, findCompetitions, type CountrySection } from './find-competitions.ts';
import type { CompetitionGroup } from './vodb-model.ts';

const group = (
	country: string | null,
	organiser: [name: string, shortName: string] | null,
	competitions: [name: string, shortName: string, slug?: string, aliases?: string[]][]
): CompetitionGroup => ({
	country,
	organisation: organiser && {
		id: organiser[1],
		slug: organiser[1].toLowerCase(),
		name: organiser[0],
		shortName: organiser[1],
		country,
		url: null
	},
	competitions: competitions.map(([name, shortName, slug, aliases = []]) => ({
		id: shortName,
		slug: slug ?? shortName.toLowerCase().replaceAll(' ', '-'),
		organisationId: organiser && organiser[1],
		name,
		shortName,
		contestCount: 1,
		problemCount: 1,
		firstYear: null,
		lastYear: null,
		aliases
	}))
});

const GROUPS = [
	group(
		'US',
		['Mathematical Association of America', 'MAA'],
		[
			['American Mathematics Competition 12', 'AMC 12'],
			['American Mathematics Competition 8', 'AMC 8']
		]
	),
	group(null, ['IMO Board', 'IMO'], [['International Mathematical Olympiad', 'IMO']]),
	group('HU', null, [['Dürer Competition', 'Dürer']]),
	group('US', null, [['Alabama Contest', 'ASMC']]),
	group(null, null, [['Asian Pacific Mathematics Olympiad', 'APMO']]),
	group(null, null, [
		['Shortlisted Problems', 'Shortlist', 'isl'],
		['Tournament of Towns', 'Towns', 'tot', ['Турнир городов', 'ToT']]
	])
];
const shortNames = (sections: CountrySection[]) =>
	sections.map(({ name, competitions }) => [name, competitions.map((entry) => entry.shortName)]);

describe('byCountry', () => {
	it('lists each country once, by name, whoever organises; no country first', () => {
		expect(shortNames(byCountry(GROUPS))).toEqual([
			['International and other', ['APMO', 'IMO', 'Shortlist', 'Towns']],
			['Hungary', ['Dürer']],
			['United States', ['ASMC', 'AMC 8', 'AMC 12']]
		]);
	});
});

describe('findCompetitions', () => {
	const find = (query: string) => shortNames(findCompetitions(byCountry(GROUPS), query));

	it('finds a competition by its name, short name, organiser and country', () => {
		expect(find('apmo')).toEqual([['International and other', ['APMO']]]);
		expect(find('pacific olympiad')).toEqual([['International and other', ['APMO']]]);
		expect(find('MAA')).toEqual([['United States', ['AMC 8', 'AMC 12']]]);
		expect(find('hungary')).toEqual([['Hungary', ['Dürer']]]);
	});

	// was: only the two printed names were looked at, and 'ISL' and 'ToT' found nothing
	it('finds a competition by its code and its other names', () => {
		expect(find('ISL')).toEqual([['International and other', ['Shortlist']]]);
		expect(find('tot')).toEqual([['International and other', ['Towns']]]);
		expect(find('турнир')).toEqual([['International and other', ['Towns']]]);
	});

	it('puts the one that goes by just that name first, with its country', () => {
		const sections = byCountry([
			group(null, null, [
				['Baltic Way Shortlist', 'Baltic Shortlist'],
				['Olympiad Shortlist', 'IMO Shortlist'],
				['The Olympiad', 'IMO']
			]),
			group('US', null, [
				['IMO Selection Test', 'TST'],
				['Practice', 'Shortlist']
			])
		]);
		expect(shortNames(findCompetitions(sections, 'imo'))).toEqual([
			['International and other', ['IMO', 'IMO Shortlist']],
			['United States', ['TST']]
		]);
		expect(shortNames(findCompetitions(sections, 'Shortlist'))).toEqual([
			['United States', ['Shortlist']],
			['International and other', ['Baltic Shortlist', 'IMO Shortlist']]
		]);
	});

	// was: AJHSME, which became the AMC 8, stood before it
	it('puts one that also went by that name behind the one that goes by it', () => {
		const sections = byCountry([
			group('US', null, [
				['American Junior High School Examination', 'AJHSME', 'ajhsme', ['AMC 8']],
				['American Mathematics Competition 8', 'AMC 8']
			])
		]);
		expect(shortNames(findCompetitions(sections, 'amc 8 2019'))).toEqual([
			['United States', ['AMC 8', 'AJHSME']]
		]);
	});

	it('forgives accents, case and spaces before a number, and takes the start of a word', () => {
		expect(find('DURER')).toEqual([['Hungary', ['Dürer']]]);
		expect(find('amc12')).toEqual([['United States', ['AMC 12']]]);
		expect(find('olymp')).toEqual([['International and other', ['APMO', 'IMO']]]);
	});

	// was: "maths" and "contest" found none that is called "Mathematics Competition"
	it('takes "math" and "contest" for what they are called in full', () => {
		expect(find('american math contest 8')).toEqual([['United States', ['AMC 8']]]);
		expect(find('american mathematical competition 12')).toEqual([['United States', ['AMC 12']]]);
		expect(find('maths competitions')).toEqual([['United States', ['AMC 8', 'AMC 12']]]);
		// also before the word is typed to its end
		expect(find('american mathem')).toEqual([['United States', ['AMC 8', 'AMC 12']]]);
	});

	// was: "amc 8 2019" found no contest, and AMC 8 stood there without the year
	it('passes over a year, which names a paper', () => {
		expect(find('amc 8 2019')).toEqual([['United States', ['AMC 8']]]);
		expect(find('2018/19 towns')).toEqual([['International and other', ['Towns']]]);
		expect(find('2019')).toEqual([]);
	});

	it('does not find letters inside a word', () => {
		expect(find('pmo')).toEqual([]);
	});

	it('lists everything when nothing is asked for', () => {
		expect(find('  -')).toEqual(find(''));
		expect(find('')).toHaveLength(3);
	});
});
