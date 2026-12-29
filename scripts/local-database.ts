/**
 * Makes the database the site runs on locally, and brings an existing one up to date.
 *
 *   node scripts/local-database.ts [--from imp_legacy] [--to site_local] [--fresh]
 *
 * `--to`, a name that begins with `site_`, is a copy of an imported database (`--from`, only read)
 * with `../data/schema/v2.sql` applied once more, the statements rendered and the read model made anew.
 * The schema file restates functions, policies and grants but alters no table: a database imported
 * under an older version makes it fail, and has to be imported again. `--fresh` replaces the copy.
 * Local server only, see `lib/local-postgres.ts`.
 */
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import {
	allowSiteLogin,
	createDatabase,
	isOwnDatabase,
	FIGURE_STORE,
	localUrl,
	SCHEMA_FILE,
	withLocal
} from './lib/local-postgres.ts';
import { renderStatements } from './lib/render-statements.ts';

const { values: options } = parseArgs({
	options: {
		from: { type: 'string', default: 'imp_legacy' },
		to: { type: 'string', default: 'site_local' },
		fresh: { type: 'boolean', default: false }
	}
});

const database = options.to;
if (!isOwnDatabase(database)) throw new Error(`Refusing to write to ${database}: see --to.`);

const exists = await withLocal('postgres', async (sql) => {
	const rows = await sql`select from pg_database where datname = ${database}`;
	return rows.length > 0;
});
if (options.fresh || !exists) {
	await createDatabase(database, options.from);
	console.log(`${database}: copied from ${options.from}`);
}

await withLocal(database, async (sql) => {
	// the schema file makes a view that is missing and leaves an older one as it is
	await sql`
		drop materialized view if exists vodb.problem_cards, vodb.problem_texts, vodb.paper_stats cascade`;
	await sql.unsafe(readFileSync(SCHEMA_FILE, 'utf8'));
	console.log(`${database}: applied the schema`);
	await allowSiteLogin(sql);
	const { rendered, upToDate } = await renderStatements(sql);
	console.log(`${database}: ${rendered} statements rendered, ${upToDate} up to date`);
	await sql`select vodb.refresh_read_model()`;
	await sql`analyze`;
});

console.log(`
Run the site on it with
  VODB_BACKEND=postgres DATABASE_URL=${localUrl(database, 'site')} VODB_FIGURE_STORE=${FIGURE_STORE}`);
