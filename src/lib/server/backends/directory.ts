/**
 * The directory of the library: every contest, paper and topic by its names. Both backends fill one
 * from their own tables, so that a query means the same to both. Pure; what it can do is in the
 * modules it puts together.
 */
import type { Offer, ProblemFilters, Suggestion, TopicFacet } from '../../vodb-model.ts';
import { createOffers } from './offers.ts';
import type { NamedPaper } from './paper-names.ts';
import { createPlaceFinder, type FindPlaces, type NamedCompetition } from './place-names.ts';
import { createQueryReader, understood, yearsOf } from './query-reading.ts';
import { createNamesOf } from './query-words.ts';
import { createSpelling, type Correct } from './spelling.ts';
import { STATEMENT_WORDS } from './statement-words.ts';
import { createSuggestions } from './suggestions.ts';
import { createTopicNames, plainWords } from './topic-names.ts';

export interface ListedCompetition extends NamedCompetition {
	shortName: string;
	name: string;
	/**
	 * What one round of it is called, "BMO Round 1". It does not name the contest, and a paper is found by
	 * its own name; but it tells that "BMO" may be this one.
	 */
	partNames: string[];
	problemCount: number;
}

export interface ListedPaper extends NamedPaper {
	/** With the name of its contest: "2020 AIME I". */
	title: string;
	/** Title of the edition it is of: "2020 AIME". */
	editionTitle: string;
	/** `false` for the problems known to be of a year and of none of its papers. */
	isPaper: boolean;
	problemCount: number;
	/** See `ContestSummary`. */
	fullCount: number | null;
}

export interface DirectoryEntries {
	/** The contests, papers and topics that have a problem. */
	competitions: ListedCompetition[];
	papers: ListedPaper[];
	topics: TopicFacet[];
	/** The names of all topics: their words are words of mathematics, see `place-names.ts`. */
	mathematics: string[];
}

export interface Directory {
	/** The places a query names. */
	findPlaces: FindPlaces;
	/** The search with what its query says turned into filters. */
	understand(filters: ProblemFilters): ProblemFilters;
	/** The query with its words put right, see `spelling.ts`. */
	correct: Correct;
	/** What the search is near to, the nearest first; `filters` as they were asked for. */
	offers(filters: ProblemFilters): Offer[];
	/** How the query of a search may go on. */
	suggest(typed: string, filters: ProblemFilters): Suggestion[];
}

export function createDirectory(entries: DirectoryEntries): Directory {
	const { competitions, papers, topics, mathematics } = entries;
	// what is no paper is found by its name, but nobody is sent to it as to a paper
	const shown = { ...entries, papers: papers.filter(({ isPaper }) => isPaper) };
	const topicNames = createTopicNames(topics);
	const findPlaces = createPlaceFinder(competitions, papers, mathematics);
	const read = createQueryReader(competitions, topicNames, findPlaces, yearsOf(papers));
	const namesOf = createNamesOf(entries);
	return {
		findPlaces,
		understand: (filters) => understood(filters, read),
		correct: createSpelling(
			[
				...topicNames.all
					.toSorted((a, b) => b.topic.problemCount - a.topic.problemCount)
					.flatMap(({ names, parts }) => [...names, ...parts]),
				...competitions.flatMap(({ names }) => names.map(({ name }) => plainWords(name)))
			],
			STATEMENT_WORDS
		),
		offers: createOffers(shown, { topics: topicNames, findPlaces, read, namesOf }),
		suggest: createSuggestions(shown, topicNames, read, namesOf)
	};
}
