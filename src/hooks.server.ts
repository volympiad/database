import type { Handle, ResolveOptions } from '@sveltejs/kit/hooks';

/** Routes with the texts of problems, by the beginning of their id. */
const WITH_TEXTS = /^\/(?:$|search|contest|problem)/;

/**
 * What a page asks for before it is read: beside its scripts and styles, which are the default, the two
 * fonts that nearly every formula is set in. The text would move when they arrive after it.
 */
const preloadFor =
	(route: string | null): ResolveOptions['preload'] =>
	({ type, path }) =>
		type === 'js' ||
		type === 'css' ||
		(WITH_TEXTS.test(route ?? '') && /KaTeX_(?:Main-Regular|Math-Italic)\b.*\.woff2$/.test(path));

/** Headers every response gets. The Content-Security-Policy is configured in vite.config.ts. */
export const handle: Handle = async ({ event, resolve }) => {
	const response = await resolve(event, { preload: preloadFor(event.route.id) });
	response.headers.set('x-content-type-options', 'nosniff');
	// a year; browsers heed it only over HTTPS, so a local run is not affected
	response.headers.set('strict-transport-security', 'max-age=31536000');
	response.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
	return response;
};
