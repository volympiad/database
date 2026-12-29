/** Global setup of the Postgres tests: an empty v2 database that every test database is copied from. */
import { readFileSync } from 'node:fs';
import {
	allowSiteLogin,
	createDatabase,
	dropDatabase,
	SCHEMA_FILE,
	withLocal,
	type LocalDatabase
} from '../../../../../scripts/lib/local-postgres.ts';

// the process id keeps two runs at the same time apart
const TEMPLATE: LocalDatabase = `site_test_${process.pid}`;

declare module 'vitest' {
	interface ProvidedContext {
		template: LocalDatabase;
	}
}

export default async function setup({
	provide
}: {
	provide: (key: 'template', value: LocalDatabase) => void;
}): Promise<() => Promise<void>> {
	await createDatabase(TEMPLATE, 'template0');
	await withLocal(TEMPLATE, async (sql) => {
		await sql.unsafe(readFileSync(SCHEMA_FILE, 'utf8'));
		await allowSiteLogin(sql);
	});
	// a database can be copied only while nobody is connected to it
	await withLocal(
		'postgres',
		(sql) => sql`alter database ${sql(TEMPLATE)} allow_connections false`
	);
	provide('template', TEMPLATE);
	return () => dropDatabase(TEMPLATE);
}
