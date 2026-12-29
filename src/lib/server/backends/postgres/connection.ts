/** Opens the pool, and refuses a database or a role the site must not run on. */
import postgres, { type PendingQuery, type Row, type Sql } from 'postgres';
import { BackendUnavailable, SearchTooLong } from '../unavailable.ts';
import { flag, readRow, text } from './row.ts';

export type { Sql };
/** A part of a query, to be put into another. */
export type Fragment = PendingQuery<Row[]>;

/** Failures of the way to the server rather than of a query: the driver's codes and Node's. */
const CONNECTION_CODES = new Set([
	'CONNECTION_CLOSED',
	'CONNECTION_ENDED',
	'CONNECTION_DESTROYED',
	'CONNECT_TIMEOUT',
	'ECONNREFUSED',
	'ECONNRESET',
	'EHOSTUNREACH',
	'ENETUNREACH',
	'ENOTFOUND',
	'EPIPE',
	'ETIMEDOUT'
]);

/** `FATAL` and `PANIC` end a session: shutting down, too many connections, no such database. */
const ENDS_SESSION = new Set(['FATAL', 'PANIC']);
/** What a statement ends with that has run into `statement_timeout`: only a search takes long. */
const QUERY_CANCELED = '57014';

function isUnavailable(cause: unknown): cause is Error {
	if (cause instanceof postgres.PostgresError) return ENDS_SESSION.has(cause.severity);
	return (
		cause instanceof Error &&
		'code' in cause &&
		typeof cause.code === 'string' &&
		CONNECTION_CODES.has(cause.code)
	);
}

/** Runs a read; a lost or refused connection becomes `BackendUnavailable`, one that is out of time `SearchTooLong`. */
export async function reaching<T>(read: () => Promise<T>): Promise<T> {
	try {
		return await read();
	} catch (cause) {
		if (cause instanceof postgres.PostgresError && cause.code === QUERY_CANCELED) {
			throw new SearchTooLong(cause.message, { cause });
		}
		if (!isUnavailable(cause)) throw cause;
		throw new BackendUnavailable(`The database cannot be reached: ${cause.message}`, { cause });
	}
}

export interface Connections {
	sql: Sql;
	/**
	 * For searches by words, the one thing a visitor can ask for that reads a large part of the
	 * library. They wait for each other and not for them the rest of the site, and none goes on for
	 * long.
	 */
	wordSearch: Sql;
	end(): Promise<void>;
}

const CONNECTIONS = 10;
const WORD_SEARCHES = 4;
/** In milliseconds. The slowest on record, a word of a third of all texts, takes a tenth of it. */
const LONGEST_WORD_SEARCH = 3000;

/**
 * Connects and checks the other side. The role check is what keeps an answer key out of reach of
 * every query but `vodb_site.reveal_answer`: with a role that may read `vodb_private` or bypasses
 * row-level security, one careless query would be a leak.
 */
export async function connect(url: string): Promise<Connections> {
	const open = (max: number, parameters: Record<string, string | number> = {}) =>
		postgres(url, {
			max,
			connect_timeout: 10,
			idle_timeout: 60,
			connection: { application_name: 'vodb-site', ...parameters }
		});
	const sql = open(CONNECTIONS);
	const wordSearch = open(WORD_SEARCHES, { statement_timeout: LONGEST_WORD_SEARCH });
	const end = async (timeout: number) => {
		await Promise.all([sql.end({ timeout }), wordSearch.end({ timeout })]);
	};
	try {
		await reaching(() => checkDatabase(sql));
		return { sql, wordSearch, end: () => end(5) };
	} catch (cause) {
		await end(1);
		throw cause;
	}
}

async function checkDatabase(sql: Sql): Promise<void> {
	const found = readRow(
		'database check',
		await sql`
			select current_user::text as role,
			       (r.rolsuper or r.rolbypassrls) as bypasses_rls,
			       coalesce(has_schema_privilege(to_regnamespace('vodb_private')::oid, 'usage'), false)
			         as enters_private,
			       to_regclass('vodb.problem_cards') is not null as has_schema,
			       -- the youngest things the site needs: the search, the note of a key, and a place in the lists for
			       -- every problem, which the index of the older view left out where it was missing
			       to_regprocedure('vodb.found_problems(jsonb)') is not null
			       and coalesce(pg_get_function_result(to_regprocedure('vodb_site.reveal_answer(uuid)'))
			                like '%note text%', false)
			       and exists (select from pg_index
			                   where indexrelid = to_regclass('vodb.problem_cards_newest_idx')
			                     and indpred is null) as is_current
			from pg_roles r where r.rolname = current_user`,
		{
			role: text,
			bypasses_rls: flag,
			enters_private: flag,
			has_schema: flag,
			is_current: flag
		}
	);
	if (found.bypasses_rls || found.enters_private) {
		throw new Error(
			`The role "${found.role}" may read answer keys directly. Connect as "vodb_site".`
		);
	}
	if (!found.has_schema) {
		throw new Error(`The role "${found.role}" sees no vodb schema: is this the problems database?`);
	}
	if (!found.is_current) {
		throw new Error(
			'The database was made by an older version of the schema, ../data/schema/v2.sql.'
		);
	}
}
