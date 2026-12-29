import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	// never inline fonts or images as data: URLs - the Content-Security-Policy below only
	// allows files from our own origin
	build: { assetsInlineLimit: 0 },
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// `node build` serves the site; the Dockerfile runs it.
			adapter: adapter(),

			// Everything is served from our own origin: fonts, KaTeX CSS, figures. The policy makes
			// that a guarantee, and it is the second line of defence for `{@html}` statements
			// (the first is sanitising at ingest).
			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['self'],
					'script-src': ['self'],
					// KaTeX positions glyphs with inline style attributes
					'style-src': ['self', 'unsafe-inline'],
					// No asset of ours needs `data:` today (figures and the logo are files, and
					// nothing is inlined, see `assetsInlineLimit`). Kept until the owner decides.
					'img-src': ['self', 'data:'],
					'font-src': ['self'],
					'connect-src': ['self'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['self'],
					'frame-ancestors': ['none']
				}
			}
		})
	],
	test: {
		expect: { requireAssertions: true },
		environment: 'node',
		include: ['{src,scripts}/**/*.spec.ts']
	}
});
