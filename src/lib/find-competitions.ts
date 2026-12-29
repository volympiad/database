/** The list of contests: by country, and those that a name finds. Pure. */
import { countryName } from './labels.ts';
import { contestWord, isYear, nameWords } from './name-words.ts';
import type { CompetitionGroup, CompetitionSummary, Organisation } from './vodb-model.ts';

export interface ListedCompetition extends CompetitionSummary {
	organisation: Organisation | null;
}

export interface CountrySection {
	/** Country code; `null` for what is international or of no recorded country. */
	code: string | null;
	name: string;
	/** By name. */
	competitions: ListedCompetition[];
}

const names = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** The competitions by country, those of no single country first. */
export function byCountry(groups: CompetitionGroup[]): CountrySection[] {
	const sections = new Map<string | null, CountrySection>();
	for (const { country: code, organisation, competitions } of groups) {
		const section = sections.get(code) ?? {
			code,
			name: code === null ? 'International and other' : countryName(code),
			competitions: []
		};
		sections.set(code, section);
		section.competitions.push(
			...competitions.map((competition) => ({ ...competition, organisation }))
		);
	}
	for (const { competitions } of sections.values()) {
		competitions.sort((a, b) => names.compare(a.name, b.name));
	}
	return [...sections.values()].sort(
		(a, b) => Number(b.code === null) - Number(a.code === null) || names.compare(a.name, b.name)
	);
}

/** A name in the words that are the same however it is written. */
const plainName = (words: string[]): string => words.map(contestWord).join(' ');

/** 0 where what was typed is exactly the name of the competition, 1 where it is another name of it, else 2. */
function rankOf({ name, shortName, slug, aliases }: ListedCompetition, wanted: string): 0 | 1 | 2 {
	const isAmong = (names: string[]) =>
		names.some((other) => plainName(nameWords(other)) === wanted);
	if (isAmong([name, shortName, slug])) return 0;
	return isAmong(aliases) ? 1 : 2;
}

/** The second half of a season: "2018/19". */
const SEASON_END = /(?<=\b\d{4})[/–-]\d\d\b/g;

/** A year is of a paper and names no contest: "AMC 8 2019" is one of AMC 8. */
function wordsWithoutYear(query: string): string[] {
	const words = nameWords(query.replace(SEASON_END, ''));
	const others = words.filter((word) => !isYear(word));
	return others.length > 0 ? others : words;
}

/**
 * The competitions in which every word of `query` but a year begins a word of one of its names, of its slug
 * ("ISL"), the organiser or the country. One that goes by just that name comes first, before
 * one that also went by it, and so does its country. Sections left without a competition are dropped.
 */
export function findCompetitions(sections: CountrySection[], query: string): CountrySection[] {
	const wanted = wordsWithoutYear(query);
	if (wanted.length === 0) return sections;
	const typed = plainName(wanted);
	const found = sections.flatMap((section) => {
		const competitions = section.competitions.filter((competition) => {
			const { name, shortName, slug, aliases, organisation } = competition;
			const words = nameWords(
				[
					name,
					shortName,
					slug,
					...aliases,
					organisation?.name,
					organisation?.shortName,
					section.name
				]
					.filter(Boolean)
					.join(' ')
			);
			return wanted.every((word) =>
				words.some((other) => other.startsWith(word) || contestWord(other) === contestWord(word))
			);
		});
		if (competitions.length === 0) return [];
		const rank = (competition: ListedCompetition) => rankOf(competition, typed);
		competitions.sort((a, b) => rank(a) - rank(b));
		return [{ section: { ...section, competitions }, rank: rank(competitions[0]) }];
	});
	return found.sort((a, b) => a.rank - b.rank).map(({ section }) => section);
}
