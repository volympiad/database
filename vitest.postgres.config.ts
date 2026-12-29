import { defineConfig } from 'vitest/config';

/**
 * The tests that need a Postgres server on this machine (`npm run test:postgres`). They are not
 * part of `npm run test:unit`, which must pass without one.
 */
export default defineConfig({
	test: {
		expect: { requireAssertions: true },
		environment: 'node',
		include: ['src/**/*.pg.ts'],
		globalSetup: 'src/lib/server/backends/postgres/test-template.ts',
		// creating a database copies files, and the machine may be busy: the limits bound a hang
		testTimeout: 120_000,
		hookTimeout: 300_000
	}
});
