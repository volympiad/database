/** Databases on this machine, for development and tests. Nothing here connects anywhere else. */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import postgres, { type Sql } from 'postgres';

const DATA_DIR = resolve(import.meta.dirname, '../../../data');

/** The local databases this package may create and drop. */
const OWN_PREFIX = 'site_';

export type LocalDatabase = `${typeof OWN_PREFIX}${string}`;

export const isOwnDatabase = (name: string): name is LocalDatabase => name.startsWith(OWN_PREFIX);

/** The database that holds the whole library, for tests of what the small one does not have. */
export const WHOLE_LIBRARY = process.env.VODB_LIBRARY ?? 'vodb_night';

/** The site's role, with a password that only the local server ever gets. */
const SITE_LOGIN = { username: 'vodb_site', password: 'local-development-only' };

/**
 * Address of a database on the local server, as its administrator or as the site. The server is the
 * one of VODB_LOCAL_SERVER_URL, else of ../data/localdb. Refuses any host but this machine: the
 * scripts that use this write.
 */
export function localUrl(database: string, as: 'administrator' | 'site' = 'administrator'): string {
	const url = new URL(
		process.env.VODB_LOCAL_SERVER_URL ??
			readFileSync(join(DATA_DIR, 'localdb/DB_URL.txt'), 'utf8').trim()
	);
	if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
		throw new Error(`Refusing ${url.hostname}: local databases only.`);
	}
	url.pathname = `/${database}`;
	if (as === 'site') Object.assign(url, SITE_LOGIN);
	return url.href;
}

/** One connection, so that a file with its own transaction runs as it is. */
export const connectLocal = (database: string): Sql =>
	postgres(localUrl(database), { max: 1, onnotice: () => {} });

export async function withLocal<T>(database: string, work: (sql: Sql) => Promise<T>): Promise<T> {
	const sql = connectLocal(database);
	try {
		return await work(sql);
	} finally {
		await sql.end();
	}
}

/**
 * Lets the site log in on the local server; the schema makes the role without a password. More
 * connections than in production: the tests run many backends at once.
 */
export async function allowSiteLogin(sql: Sql): Promise<void> {
	await sql.unsafe(
		`alter role ${SITE_LOGIN.username} connection limit 200 password '${SITE_LOGIN.password}'`
	);
}

/** Creates a database, replacing one of the same name. `template` must have no other session. */
export const createDatabase = (name: LocalDatabase, template: string): Promise<void> =>
	withLocal('postgres', async (sql) => {
		await sql`drop database if exists ${sql(name)}`;
		await sql`create database ${sql(name)} template ${sql(template)}`;
	});

export const dropDatabase = (name: LocalDatabase): Promise<void> =>
	withLocal('postgres', async (sql) => {
		await sql`drop database if exists ${sql(name)} with (force)`;
	});

export const SCHEMA_FILE = join(DATA_DIR, 'schema/v2.sql');
/** Figure files by SHA-256, as the pipeline writes them. */
export const FIGURE_STORE = join(DATA_DIR, 'figures/store');
