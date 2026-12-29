/**
 * VODB data access - THE SEAM.
 *
 * Every page and endpoint reads the problems database through the functions exported at the
 * bottom of this file and through nothing else. A backend implements `VodbBackend`; which one is
 * used is decided once per process by the `VODB_BACKEND` environment variable (see `src/env.ts`):
 *
 *   fixture   in-memory backend over a JSON file built by `npm run fixture` (default)
 *   postgres  the problems database, see `backends/postgres.ts`
 *
 * The data model the functions speak is `src/lib/vodb-model.ts`; its types are re-exported here
 * for server code. Anything that may run in the browser imports them from the model instead.
 *
 * When no backend can be loaded (no fixture file, the database is down) every
 * function below fails with HTTP 503 and `UNAVAILABLE_MESSAGE`, the cause is logged on the
 * server, and the next request tries again. Pages that are plain prose wrap their optional
 * numbers in `whenAvailable` and keep working; `/healthz` reports the state to a deploy check.
 * A backend that did load is kept for the life of the process. A new fixture therefore needs a
 * restart; the postgres backend reads the live database, and answers 503 while it is unreachable.
 */

import { error, isHttpError } from '@sveltejs/kit';
import { DATABASE_URL, VODB_BACKEND, VODB_FIGURE_STORE, VODB_FIXTURE_DIR } from '$app/env/private';
import type {
	Answer,
	AssetFile,
	CompetitionDetail,
	CompetitionGroup,
	ContestDetail,
	DatabaseStats,
	Facets,
	Id,
	LanguageCode,
	Offer,
	Page,
	PageRequest,
	ProblemDetail,
	ProblemFilters,
	ProblemSummary,
	SourceSummary,
	StatementSource,
	Suggestion
} from '../vodb-model.ts';
import * as spelling from './backends/spelling.ts';
import { BackendUnavailable, SearchTooLong } from './backends/unavailable.ts';

export type * from '../vodb-model.ts';

// ───────────────────────────────────────────────────────────────── backend

/** What a data source has to provide. The fixture backend is the reference implementation. */
export interface VodbBackend {
	/** Filtered, sorted, keyset-paginated problem search. Never returns `hidden` problems. */
	searchProblems(filters: ProblemFilters, page?: PageRequest): Promise<Page<ProblemSummary>>;

	/**
	 * The same search with what its `q` says turned into filters: a contest, a topic, a year, a
	 * difficulty. `q` keeps the rest, and names of papers and problems; see `query-reading.ts`.
	 */
	understand(filters: ProblemFilters): Promise<ProblemFilters>;

	/**
	 * The papers, contest or topic a search comes near to, the nearest first; often none. It takes the
	 * search as it was asked for, before `understand`.
	 */
	listOffers(asked: ProblemFilters): Promise<Offer[]>;

	/** A query with its words put right to those of names and texts, `null` when nothing is to be put right. */
	correctSpelling(query: string): Promise<string | null>;

	/** How the query `typed` beside these filters may go on, the most likely first. */
	suggest(typed: string, filters: ProblemFilters): Promise<Suggestion[]>;

	/**
	 * A problem by the slug of ANY of its appearances, or by a legacy slug. The result's
	 * `appearance` is the one the slug names (the primary one for a legacy slug); redirect to
	 * `appearance.slug` when it differs from the slug asked for. `null` when unknown or hidden.
	 */
	getProblem(slug: string, options?: { language?: LanguageCode }): Promise<ProblemDetail | null>;

	/**
	 * The text of a problem in one of its languages, to copy. `null` when there is none in it or it
	 * may not be shown: this never gives more than the statement of `getProblem`.
	 */
	getSource(slug: string, language: LanguageCode): Promise<StatementSource | null>;

	/**
	 * A paper with its problems in order, `null` when none of them is held. Each is in the language
	 * asked for where there is a text in it, else in its usual one.
	 */
	getContest(slug: string, options?: { language?: LanguageCode }): Promise<ContestDetail | null>;

	/** A competition with its editions by year, `null` when no problem of it is held. */
	getCompetition(slug: string): Promise<CompetitionDetail | null>;

	/** Every competition that has at least one problem, by organisation. */
	listCompetitions(): Promise<CompetitionGroup[]>;

	/**
	 * One problem of each main subject from a well known contest, to show on the home page. The
	 * choice depends on `day`, any text that names it, and on nothing else.
	 */
	listFeatured(day: string): Promise<ProblemSummary[]>;

	/** Filter options and their bounds. */
	listFacets(): Promise<Facets>;

	getStats(): Promise<DatabaseStats>;

	/** Sources of the served problems with their recorded terms, largest first. */
	listSources(): Promise<SourceSummary[]>;

	/** The answer key of a problem, `null` when there is none (proofs) or the problem is unknown. */
	revealAnswer(problemId: Id): Promise<Answer | null>;

	/**
	 * Bytes for `/assets/{file}`. Backends whose figure URLs point at object storage return
	 * `null` for everything.
	 */
	readAsset(file: string): Promise<AssetFile | null>;
}

let backend: Promise<VodbBackend> | undefined;

async function load(): Promise<VodbBackend> {
	if (VODB_BACKEND === 'postgres') {
		const { createPostgresBackend } = await import('./backends/postgres.ts');
		const postgres = await createPostgresBackend({
			url: DATABASE_URL,
			figureStore: VODB_FIGURE_STORE
		});
		// adapter-node says so when the last request is answered; an open pool would keep the process for a minute
		process.once('sveltekit:shutdown', () => void postgres.close());
		return postgres;
	}
	const { loadFixtureBackend } = await import('./backends/fixture.ts');
	return loadFixtureBackend(VODB_FIXTURE_DIR);
}

/** What a reader is told while there is no database to read. The cause goes to the server log. */
const UNAVAILABLE_MESSAGE = 'The Database is down right now. Try again in a minute.';
const TOO_LONG_MESSAGE = 'This search took too long. Try fewer words.';

let lastFailure: string | undefined;

/** Answers 503, and logs the cause once per distinct cause, not once per request. */
function unavailable(cause: unknown): never {
	const reason = cause instanceof Error ? cause.message : String(cause);
	if (reason !== lastFailure) console.error(`[vodb] unavailable: ${reason}`);
	lastFailure = reason;
	error(503, UNAVAILABLE_MESSAGE);
}

/**
 * Reads from the process-wide backend, created on first use. A failed load is not kept: the next
 * call tries again, so the site recovers on its own once the data is there. A successful load is
 * never repeated.
 */
async function ask<T>(read: (loaded: VodbBackend) => Promise<T>): Promise<T> {
	backend ??= load();
	const loading = backend;
	let loaded: VodbBackend;
	try {
		loaded = await loading;
	} catch (cause) {
		if (backend === loading) backend = undefined;
		unavailable(cause);
	}
	try {
		const value = await read(loaded);
		lastFailure = undefined;
		return value;
	} catch (cause) {
		if (cause instanceof BackendUnavailable) unavailable(cause);
		if (cause instanceof SearchTooLong) error(503, TOO_LONG_MESSAGE);
		throw cause;
	}
}

/**
 * For pages that work without the database: the value, or `null` while no backend is available.
 * Any other failure is still an error.
 */
export async function whenAvailable<T>(read: Promise<T>): Promise<T | null> {
	try {
		return await read;
	} catch (err) {
		if (isHttpError(err, 503)) return null;
		throw err;
	}
}

export const searchProblems: VodbBackend['searchProblems'] = (filters, page) =>
	ask((vodb) => vodb.searchProblems(filters, page));

export const understand: VodbBackend['understand'] = (filters) =>
	ask((vodb) => vodb.understand(filters));

export const listOffers: VodbBackend['listOffers'] = (filters) =>
	ask((vodb) => vodb.listOffers(filters));

/**
 * "Did you mean": the query of a search with its words put right, where these find many more problems than the
 * `total` that has all of what was asked for, and how many. `asked` is the search before `understand`.
 */
export const didYouMean = (asked: ProblemFilters, total: number): Promise<spelling.Meant | null> =>
	ask((vodb) =>
		spelling.didYouMean(
			asked,
			total,
			(q) => vodb.correctSpelling(q),
			async (q) => {
				const filters = await vodb.understand({ ...asked, q });
				const { isClosest, total: found } = await vodb.searchProblems(filters, { limit: 1 });
				return isClosest ? 0 : (found ?? 0);
			}
		)
	);

export const suggest: VodbBackend['suggest'] = (typed, filters) =>
	ask((vodb) => vodb.suggest(typed, filters));

export const getProblem: VodbBackend['getProblem'] = (slug, options) =>
	ask((vodb) => vodb.getProblem(slug, options));

export const getSource: VodbBackend['getSource'] = (slug, language) =>
	ask((vodb) => vodb.getSource(slug, language));

export const getContest: VodbBackend['getContest'] = (slug, options) =>
	ask((vodb) => vodb.getContest(slug, options));

export const getCompetition: VodbBackend['getCompetition'] = (slug) =>
	ask((vodb) => vodb.getCompetition(slug));

export const listCompetitions: VodbBackend['listCompetitions'] = () =>
	ask((vodb) => vodb.listCompetitions());

export const listFeatured: VodbBackend['listFeatured'] = (day) =>
	ask((vodb) => vodb.listFeatured(day));

export const listFacets: VodbBackend['listFacets'] = () => ask((vodb) => vodb.listFacets());

export const getStats: VodbBackend['getStats'] = () => ask((vodb) => vodb.getStats());

export const listSources: VodbBackend['listSources'] = () => ask((vodb) => vodb.listSources());

export const revealAnswer: VodbBackend['revealAnswer'] = (problemId) =>
	ask((vodb) => vodb.revealAnswer(problemId));

export const readAsset: VodbBackend['readAsset'] = (file) => ask((vodb) => vodb.readAsset(file));
