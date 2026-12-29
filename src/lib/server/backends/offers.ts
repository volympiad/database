/**
 * What stands above the results of a search that comes near to a paper, a contest or a topic: the
 * way there. "2020 AIME" lists thirty problems, and most who ask for it want one of the two papers.
 * Pure.
 */
import type { Offer, ProblemFilters, TopicFacet } from '../../vodb-model.ts';
import { WELL_KNOWN_COMPETITIONS } from '../../well-known.ts';
import { collator, inYears } from './browse-order.ts';
import type { DirectoryEntries, ListedCompetition, ListedPaper } from './directory.ts';
import type { FindPlaces, MeantPlace } from './place-names.ts';
import { understood, type ReadQuery } from './query-reading.ts';
import { inWords, yearAlone, type NamesOf } from './query-words.ts';
import { plainWords, type TopicNames } from './topic-names.ts';

/** More are a list of their own, which is on the page of the contest. */
const MAX_OFFERS = 4;
/** Contests of a like name; "JBMO" begins the names of a dozen. */
const MAX_NAMESAKES = 3;
/** "BMO Round 1" may be meant with "BMO", and not "IMO national team selection test" with "IMO". */
const MAX_MORE_WORDS = 2;

const ofPaper = ({ slug, title, problemCount, fullCount }: ListedPaper): Offer => ({
	kind: 'paper',
	slug,
	name: title,
	problemCount,
	fullCount
});
const ofTopic = ({ slug, name, problemCount }: TopicFacet): Offer => ({
	kind: 'topic',
	slug,
	name,
	problemCount
});

const beginsWith = (name: string[], words: string[]) =>
	words.length > 0 && words.every((word, index) => name[index] === word);

/** What is known of all contests, from the directory. */
interface Knowledge {
	topics: TopicNames;
	findPlaces: FindPlaces;
	read: ReadQuery;
	namesOf: NamesOf;
}

export function createOffers(
	{ competitions, papers }: DirectoryEntries,
	{ topics, findPlaces, read, namesOf }: Knowledge
): (asked: ProblemFilters) => Offer[] {
	const competitionBySlug = new Map(competitions.map((entry) => [entry.slug, entry]));
	const paperBySlug = new Map(papers.map((entry) => [entry.slug, entry]));
	const papersOf = Map.groupBy(papers, ({ competition }) => competition);
	const ofCompetition = ({ slug, shortName }: ListedCompetition): Offer[] => {
		const paperCount = papersOf.get(slug)?.length ?? 0;
		return paperCount > 0 ? [{ kind: 'competition', slug, name: shortName, paperCount }] : [];
	};

	/**
	 * The papers a query names, or the contests: those it names as well as the first. More papers
	 * than a few are not what somebody asked for by name.
	 */
	function named(query: string, chosen: string[] | undefined): Offer[] {
		const [first, ...others] = findPlaces(query).places.filter(
			// the problems of a year that are of none of its papers are not what is asked for
			({ kind, slug }) => kind === 'competition' || paperBySlug.has(slug)
		);
		if (!first || first.relevance <= 0) return [];
		const alike = [first, ...others].filter(
			({ isWhole, label, relevance }) =>
				isWhole === first.isWhole && label === first.label && relevance > 0
		);
		const slugsOf = (kind: MeantPlace['kind']) =>
			alike.flatMap((place) => (place.kind === kind ? place.slug : []));
		const isChosen = (slug: string) => !chosen?.length || chosen.includes(slug);
		const namedPapers = slugsOf('paper')
			.flatMap((slug) => paperBySlug.get(slug) ?? [])
			.filter(({ competition }) => isChosen(competition));
		// a number of a whole contest, "imo 5", asks for no paper
		const namedContests = first.label === null ? slugsOf('competition').filter(isChosen) : [];
		return [
			...namedContests
				.flatMap((slug) => competitionBySlug.get(slug) ?? [])
				.flatMap(ofCompetition)
				.slice(0, MAX_OFFERS),
			...(namedPapers.length <= MAX_OFFERS ? namedPapers.map(ofPaper) : [])
		];
	}

	/** The one contest that is asked for, or its papers of the one year. */
	function ofChosen({ competitions: chosen, yearFrom, yearTo }: ProblemFilters): Offer[] {
		const only = chosen?.length === 1 ? competitionBySlug.get(chosen[0]) : undefined;
		if (!only) return [];
		if (yearFrom === undefined && yearTo === undefined) return ofCompetition(only);
		if (yearFrom === undefined || yearFrom !== yearTo) return [];
		const ofYear = (papersOf.get(only.slug) ?? [])
			.filter(({ year }) => year === yearFrom)
			.sort((a, b) => collator.compare(a.title, b.title));
		// of a year that is not held, the contest says which are
		if (ofYear.length === 0) return ofCompetition(only);
		if (ofYear.length <= MAX_OFFERS) return ofYear.map(ofPaper);
		const [{ editionTitle }] = ofYear;
		return [
			{
				kind: 'year',
				slug: only.slug,
				name: editionTitle,
				year: yearFrom,
				paperCount: ofYear.length
			}
		];
	}

	/**
	 * The contests whose names go on from the one that was typed, for who types "HMMT" may mean the one in
	 * November, and "BMO" is British as well as Balkan.
	 */
	function namesakes(asked: ProblemFilters): Offer[] {
		const { q, ...beside } = asked;
		const reading = q === undefined ? null : read(q, beside);
		const only = reading?.competitions.length === 1 ? reading.competitions[0] : undefined;
		if (!reading || !only) return [];
		const typed = plainWords(q!);
		/** The longest name of the contest that is in the query. */
		const [name] = competitionBySlug
			.get(only)!
			.names.map((entry) => plainWords(entry.name))
			.filter((words) => typed.some((_, from) => beginsWith(typed.slice(from), words)))
			.sort((a, b) => b.length - a.length);
		if (!name) return [];
		const { first, last } = reading.years ?? { first: null, last: null };
		const range = { yearFrom: first ?? undefined, yearTo: last ?? undefined };
		const year = first === last ? first : null;
		const rankOf = ({ slug }: ListedCompetition) =>
			WELL_KNOWN_COMPETITIONS.includes(slug) ? WELL_KNOWN_COMPETITIONS.indexOf(slug) : Infinity;
		const goesOn = (other: string) => {
			const words = plainWords(other);
			return beginsWith(words, name) && words.length <= name.length + MAX_MORE_WORDS;
		};
		return competitions
			.filter(
				({ slug, names, partNames }) =>
					slug !== only &&
					[...names.map((other) => other.name), ...partNames].some(
						(other) => other !== slug && goesOn(other)
					) &&
					(!reading.years || papersOf.get(slug)?.some((paper) => inYears(paper.year, range)))
			)
			.sort((a, b) => {
				const [first, second] = [rankOf(a), rankOf(b)];
				return first === second ? b.problemCount - a.problemCount : first - second;
			})
			.slice(0, MAX_NAMESAKES)
			.map(({ slug, shortName }) => ({
				kind: 'namesake',
				slug,
				name: [shortName, year].filter(Boolean).join(' '),
				search: inWords(beside, { ...reading, competitions: [slug] }, namesOf, read)
			}));
	}

	/** The number, for whoever did not mean the year. */
	function asNumber({ q, ...beside }: ProblemFilters): Offer[] {
		const reading = q === undefined ? null : read(q, beside);
		const year = reading && yearAlone(reading);
		if (year === null) return [];
		const name = `“${year}” in the text of a problem`;
		return [{ kind: 'words', name, search: { ...beside, q: `"${year}"` } }];
	}

	return (asked) => {
		const meaning = understood(asked, read);
		const others = [...namesakes(asked), ...asNumber(asked)];
		if (meaning.q === undefined) return [...ofChosen(meaning), ...others];
		const words = plainWords(meaning.q);
		const topic = topics.near(words) ?? topics.within(words);
		const isNew = topic !== undefined && !meaning.topics?.includes(topic.slug);
		return [
			...named(meaning.q, meaning.competitions),
			...(isNew ? [ofTopic(topic)] : []),
			...others
		];
	};
}
