/**
 * What the fixture backend says about the database as a whole. The tables never change while the
 * process lives, so the backend computes each of these once. Pure: index in, numbers out.
 */
import { ANSWER_KINDS } from '../../catalogue/answer-types.ts';
import {
	SITE_LANGUAGE,
	type DatabaseStats,
	type Facets,
	type SourceSummary
} from '../../vodb-model.ts';
import { languagesToOffer } from '../../labels.ts';
import { WELL_KNOWN_COMPETITIONS } from '../../well-known.ts';
import { collator } from './browse-order.ts';
import { isInviting, readsWell, type FeaturedCandidate } from './featured.ts';
import type { FixtureData } from './fixture-format.ts';
import {
	askedTypeOf,
	showsStatement,
	usualStatement,
	type FixtureIndex,
	type Row
} from './fixture-index.ts';
import { sumSources } from './sources.ts';

function bounds(values: number[]): { min: number; max: number } | null {
	if (values.length === 0) return null;
	let min = values[0];
	let max = values[0];
	for (const value of values) {
		if (value < min) min = value;
		if (value > max) max = value;
	}
	return { min, max };
}

const yearsOf = (rows: Row[]) =>
	bounds(rows.flatMap((row) => row.appearances.flatMap(({ contest }) => contest?.year ?? [])));

/** The filter options that match at least one row. */
export function facetsOf(data: FixtureData, { rows, organisationOf }: FixtureIndex): Facets {
	const problemsOfTopic = new Map<string, number>();
	for (const slug of rows.flatMap((row) => [...row.topicClosure])) {
		problemsOfTopic.set(slug, (problemsOfTopic.get(slug) ?? 0) + 1);
	}
	const usedAnswerTypes = new Set(rows.map((row) => askedTypeOf(row.problem)));
	const usedCompetitions = new Set(
		rows.flatMap((row) => row.appearances.map(({ competition }) => competition.slug))
	);
	const depth = (topic: { slug: string }) => topic.slug.split('/').length;
	return {
		competitions: data.competitions
			.filter((competition) => usedCompetitions.has(competition.slug))
			.sort((a, b) => collator.compare(a.shortName, b.shortName))
			.map((competition) => ({
				slug: competition.slug,
				shortName: competition.shortName,
				name: competition.name,
				organisation: organisationOf(competition)?.shortName ?? null
			})),
		topics: data.topics
			.flatMap((topic) => {
				const problemCount = problemsOfTopic.get(topic.slug);
				return problemCount === undefined ? [] : { ...topic, problemCount };
			})
			.sort((a, b) => depth(a) - depth(b) || collator.compare(a.name, b.name)),
		answerTypes: ANSWER_KINDS.filter(({ stored }) =>
			stored.some((type) => usedAnswerTypes.has(type))
		).map(({ kind }) => kind),
		languages: languagesToOffer(rows.flatMap((row) => row.texts.map(({ language }) => language))),
		years: yearsOf(rows),
		difficulty: bounds(rows.flatMap((row) => row.problem.difficulty ?? []))
	};
}

export function statsOf(rows: Row[]): DatabaseStats {
	const contests = new Set<string>();
	const competitions = new Set<string>();
	for (const { contest, competition } of rows.flatMap((row) => row.appearances)) {
		if (contest) contests.add(contest.slug);
		competitions.add(competition.slug);
	}
	return {
		problems: rows.length,
		contests: contests.size,
		competitions: competitions.size,
		backend: 'fixture'
	};
}

/** The problems that may be shown on the home page, see `featured.ts`. */
export function featuredCandidatesOf(rows: Row[]): FeaturedCandidate[] {
	return rows.flatMap(({ problem, appearances: [place], topicClosure }) => {
		const statement = usualStatement(problem);
		const subjects = [...topicClosure].filter((slug) => !slug.includes('/'));
		const asked = askedTypeOf(problem);
		const isCandidate =
			WELL_KNOWN_COMPETITIONS.includes(place.competition.slug) &&
			place.label !== null &&
			asked !== null &&
			!problem.answerType?.startsWith('select:') &&
			subjects.length === 1 &&
			statement.language === SITE_LANGUAGE &&
			showsStatement(problem, statement) &&
			!statement.html.includes('<figure') &&
			readsWell(statement.source);
		if (!isCandidate || problem.difficulty === null) return [];
		return {
			id: problem.id,
			competition: place.competition.slug,
			subject: subjects[0],
			isInviting: isInviting(problem.difficulty, asked === 'proof')
		};
	});
}

/** The sources of the rows, the largest first. */
export function sourcesOf(rows: Row[]): SourceSummary[] {
	return sumSources(
		rows.map(({ problem: { provenance } }) => ({
			name: provenance.sourceName,
			url: null,
			licences: provenance.licences.filter(({ layer }) => layer === 'copy'),
			problems: 1
		}))
	);
}
