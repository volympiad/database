import { defineEnvVars } from '@sveltejs/kit/env';

/**
 * Environment variables the site reads, all optional and all server-only.
 * Import them from `$app/env/private`.
 */
export const variables = defineEnvVars({
	VODB_BACKEND: {
		description:
			'Which data backend src/lib/server/vodb.ts uses: "fixture" (default) or "postgres".',
		schema: (value) => {
			const backend = value?.trim() || 'fixture';
			if (backend !== 'fixture' && backend !== 'postgres') {
				throw new Error('VODB_BACKEND must be "fixture" or "postgres"');
			}
			return backend;
		}
	},
	VODB_FIXTURE_DIR: {
		description: 'Directory written by "npm run fixture", relative to the working directory.',
		schema: (value) => value?.trim() || '.fixture'
	},
	DATABASE_URL: {
		description: 'Connection string of the role vodb_site, used by the "postgres" backend only.',
		schema: (value) => value?.trim() || undefined
	},
	VODB_FIGURE_STORE: {
		description:
			'Directory of the figure files, named by their SHA-256; used by the "postgres" backend only.',
		schema: (value) => value?.trim() || undefined
	}
});
