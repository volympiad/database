/**
 * Statements are stored with figure placeholders, `<figure data-asset="ID"></figure>`, so that
 * the HTML does not depend on where the images live, and the Postgres backend holds the answer
 * options apart from the body. Backends put the pieces together here, just before handing a
 * statement to a page.
 */

export interface FigureTarget {
	/** Absolute or site-relative image URL. */
	url: string;
	alt: string;
	/** Hint for styling: vector line art is inverted in dark mode, photographs are not. */
	kind: 'asymptote' | 'image';
	width?: number | null;
	height?: number | null;
}

/** What a placeholder stands for: an image, a figure known to be lost, or nothing we know of. */
export type FigureLookup = (assetId: string) => FigureTarget | 'missing' | null | undefined;

// data-alt is what the author of the statement wrote; the figure's own row knows better
const FIGURE = /<figure data-asset="([A-Za-z0-9_-]+)"(?: data-alt="[^"]*")?><\/figure>/g;

const escapeAttribute = (value: string) =>
	value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** So many times as wide as high, and a figure shrunk to a phone is a line nobody can read. */
const STRIP_RATIO = 7;

/** In CSS pixels. A higher figure is shown smaller: a column of drawings would fill three screens. */
const MAX_HEIGHT = 640;

/** The attributes that give a figure its size on the page. */
function sizeOf({ width, height }: FigureTarget): { figure: string; image: string } {
	if (!width || !height) return { figure: '', image: '' };
	const scale = Math.min(1, MAX_HEIGHT / height);
	return {
		figure: width / height > STRIP_RATIO ? ' data-shape="strip"' : '',
		image: ` width="${Math.round(width * scale)}" height="${Math.round(height * scale)}"`
	};
}

/**
 * Replaces every placeholder with `<figure><img></figure>`. A placeholder whose asset is
 * unknown is removed rather than left as an empty box; one whose figure is lost says so, because
 * the statement may not make sense without it.
 */
export function resolveFigures(html: string, lookup: FigureLookup): string {
	return html.replace(FIGURE, (_, id: string) => {
		const target = lookup(id);
		if (!target) return '';
		if (target === 'missing') {
			return '<figure class="vo-figure">[A diagram is missing here. See the source.]</figure>';
		}
		const size = sizeOf(target);
		return (
			`<figure class="vo-figure" data-kind="${target.kind}"${size.figure}>` +
			`<img src="${escapeAttribute(target.url)}" alt="${escapeAttribute(target.alt)}"${size.image} loading="lazy" decoding="async">` +
			`</figure>`
		);
	});
}

export interface OptionHtml {
	label: string;
	/** `null` for an option that is only a label, its content being in the body or in a figure. */
	html: string | null;
}

/** Before and after the content of an option in the list below a statement. */
const optionStart = (label: string) =>
	`<li><span class="vo-option-label">(${escapeAttribute(label)})</span><div>`;
const OPTION_END = '</div></li>';
const LIST_START = '<ul class="vo-options">';

/**
 * The statement with its answer options below it, in printed order. Options that are all bare
 * labels say nothing the answer field does not, and are left out.
 */
export function withOptions(html: string, options: OptionHtml[]): string {
	if (options.every((option) => option.html === null)) return html;
	const items = options.map(
		({ label, html: body }) => `${optionStart(label)}${body ?? ''}${OPTION_END}`
	);
	return `${html}${LIST_START}${items.join('')}</ul>`;
}

/**
 * The content of an option as `withOptions` has put it below the statement; `null` when it has not, and
 * for an option that is a figure or empty: its label says as much.
 */
export function optionOf(html: string, label: string): string | null {
	const list = html.lastIndexOf(LIST_START);
	const start = list === -1 ? -1 : html.indexOf(optionStart(label), list);
	if (start === -1) return null;
	const from = start + optionStart(label).length;
	const next = html.indexOf(`${OPTION_END}<li><span class="vo-option-label">`, from);
	// the list is the end of the statement
	const content = html.slice(from, next === -1 ? html.length - `${OPTION_END}</ul>`.length : next);
	return content === '' || content.includes('<figure') ? null : content;
}
