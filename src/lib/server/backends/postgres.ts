/**
 * Postgres backend: the v2 problems schema (../data/schema/v2.sql), read as the role `vodb_site`.
 *
 * This file connects and puts the pieces together. Each concern is one module of `postgres/`; the
 * semantics are those of the fixture backend, and `contract.ts` holds both to them.
 */
import type { VodbBackend } from '../vodb.ts';
import { chooseFeatured } from './featured.ts';
import { cached } from './postgres/cached.ts';
import { loadFacets, loadProfile, loadSources, loadStats } from './postgres/catalogue.ts';
import { connect, reaching } from './postgres/connection.ts';
import { loadFeaturedCandidates } from './postgres/featured.ts';
import { readFigure } from './postgres/figures.ts';
import { getCompetition, getContest, listCompetitions } from './postgres/papers.ts';
import { getProblem, getSource, revealAnswer } from './postgres/problem.ts';
import { loadProblems, summaryOf } from './postgres/problems.ts';
import { searchProblems } from './postgres/search.ts';

interface PostgresOptions {
	/** Connection string of the role `vodb_site`. */
	url: string | undefined;
	/** Directory of the figure files, named by their SHA-256. */
	figureStore: string | undefined;
}

/**
 * How long numbers about the whole catalogue may lag behind it. The catalogue itself changes when
 * an import refreshes the read model, which is rare.
 */
const CATALOGUE_TTL_MS = 5 * 60_000;

export interface PostgresBackend extends VodbBackend {
	/** Ends the connections, for tests: the site keeps its backend for the life of the process. */
	close(): Promise<void>;
}

export async function createPostgresBackend(options: PostgresOptions): Promise<PostgresBackend> {
	const { url, figureStore } = options;
	if (!url) throw new Error('VODB_BACKEND is "postgres" but DATABASE_URL is not set.');
	if (!figureStore) throw new Error('VODB_BACKEND is "postgres" but VODB_FIGURE_STORE is not set.');
	const connections = await connect(url);
	const { sql } = connections;

	const profile = cached(() => loadProfile(sql), CATALOGUE_TTL_MS);
	const facets = cached(async () => loadFacets(sql, await profile()), CATALOGUE_TTL_MS);
	const stats = cached(() => loadStats(sql), CATALOGUE_TTL_MS);
	const sources = cached(() => loadSources(sql), CATALOGUE_TTL_MS);
	const candidates = cached(() => loadFeaturedCandidates(sql), CATALOGUE_TTL_MS);
	const competitions = cached(() => listCompetitions(sql), CATALOGUE_TTL_MS);

	return {
		searchProblems: (filters, page) =>
			reaching(async () => searchProblems(connections, await profile(), filters, page)),
		understand: (filters) => reaching(async () => (await profile()).directory.understand(filters)),
		listOffers: (asked) => reaching(async () => (await profile()).directory.offers(asked)),
		correctSpelling: (query) => reaching(async () => (await profile()).directory.correct(query)),
		suggest: (typed, filters) =>
			reaching(async () => (await profile()).directory.suggest(typed, filters)),
		getProblem: (slug, choice) => reaching(() => getProblem(sql, slug, choice)),
		getSource: (slug, language) => reaching(() => getSource(sql, slug, language)),
		getContest: (slug, choice) => reaching(() => getContest(sql, slug, choice)),
		getCompetition: (slug) => reaching(() => getCompetition(sql, slug)),
		listCompetitions: () => reaching(competitions),
		listFeatured: (day) =>
			reaching(async () => {
				const chosen = chooseFeatured(await candidates(), day);
				const problems = await loadProblems(sql, chosen);
				return chosen.flatMap((id) => {
					const problem = problems.get(id);
					// left out when it was withdrawn or withheld since the candidates were read
					return problem?.statementHtml ? summaryOf(problem, problem.placements[0]) : [];
				});
			}),
		listFacets: () => reaching(facets),
		getStats: () => reaching(stats),
		listSources: () => reaching(sources),
		revealAnswer: (problemId) => reaching(() => revealAnswer(sql, problemId)),
		readAsset: (file) => reaching(() => readFigure(sql, figureStore, file)),
		close: connections.end
	};
}
