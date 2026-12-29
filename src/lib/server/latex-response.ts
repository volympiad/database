/** What `/latex` answers with: text to copy, below comments that say where it is from and whose it is. */
import { site } from '#lib/site.ts';

interface Copied {
	title: string;
	/** The path of its page. */
	href: string;
	/** The credits of its texts. */
	credits: (string | null)[];
	latex: string;
}

export function latexResponse({ title, href, credits, latex }: Copied): Response {
	const comments = [`${title}, ${site.url}${href}`, ...new Set(credits)].filter(Boolean);
	return new Response([...comments.map((comment) => `% ${comment}`), latex].join('\n'), {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'public, max-age=3600'
		}
	});
}
