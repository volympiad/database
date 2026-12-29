import { defineConfig, devices } from '@playwright/test';
import { FIGURE_STORE, localUrl, WHOLE_LIBRARY } from './scripts/lib/local-postgres.ts';

// Ports of our own, so the tests do not collide with a dev or preview server on the default
// ports. `--bypass-lock`: Vite refuses to start a second preview server in one project
// directory; the tests need up to four, and must also run while a developer's `npm run preview` is up.
const port = Number(process.env.E2E_PORT ?? 4319);

/** A server over the production build: run `npm run build` first (`npm run test:e2e` does). */
const preview = (offset: number, env: Record<string, string>) => ({
	command: `npm run preview -- --port ${port + offset} --strictPort --bypass-lock`,
	port: port + offset,
	reuseExistingServer: false,
	// empty, so that a DATABASE_URL in a developer's .env never reaches a test server
	env: { DATABASE_URL: '', ...env }
});

/**
 * The backend under test. `VODB_BACKEND=postgres` runs the suite on the local database that
 * `npm run db:local` makes; what is true of one backend's data only is in `*.fixture.e2e.ts` and
 * `*.postgres.e2e.ts`.
 */
const backend = process.env.VODB_BACKEND === 'postgres' ? 'postgres' : 'fixture';
const onDatabase = (name: string) => ({
	VODB_BACKEND: 'postgres',
	DATABASE_URL: localUrl(name, 'site'),
	VODB_FIGURE_STORE: FIGURE_STORE
});
const DATA: Record<typeof backend, () => Record<string, string>> = {
	fixture: () => ({ VODB_BACKEND: 'fixture' }),
	postgres: () => onDatabase('site_local')
};

/** What `tests/nodata.e2e.ts` reads: the backend, and where the two servers without data listen. */
process.env.E2E_BACKEND = backend;
process.env.E2E_NO_FIXTURE_URL = `http://localhost:${port + 1}`;
process.env.E2E_UNREACHABLE_URL = `http://localhost:${port + 2}`;
/** And `tests/corpus.postgres.e2e.ts`: the site on the whole library. */
process.env.E2E_LIBRARY_URL = `http://localhost:${port + 3}`;

export default defineConfig({
	testDir: 'tests',
	testMatch: '**/*.e2e.ts',
	testIgnore: backend === 'fixture' ? '**/*.postgres.e2e.ts' : '**/*.fixture.e2e.ts',
	fullyParallel: true,
	forbidOnly: Boolean(process.env.CI),
	// A busy machine is slow, not wrong: the limits only bound how long a real failure takes.
	timeout: 180_000,
	expect: { timeout: 60_000 },
	reporter: [['list']],
	use: {
		baseURL: `http://localhost:${port}`,
		// scroll bars that take room, as on Windows and on a Mac with a mouse
		launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] }
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: [
		// the site with data
		preview(0, DATA[backend]()),
		// a deployment whose data did not arrive: no fixture file where it is looked for
		preview(1, { VODB_BACKEND: 'fixture', VODB_FIXTURE_DIR: 'test-results/no-such-fixture' }),
		// a deployment whose database is down: nothing listens on port 1
		preview(2, {
			VODB_BACKEND: 'postgres',
			DATABASE_URL: 'postgres://vodb_site@127.0.0.1:1/vodb',
			VODB_FIGURE_STORE: FIGURE_STORE
		}),
		...(backend === 'postgres' ? [preview(3, onDatabase(WHOLE_LIBRARY))] : [])
	]
});
