/** The size an SVG file gives itself. Pure. */

/**
 * Width and height on the root element, in CSS pixels, as `../vodb-admin/figures` writes them. Throws for a file
 * without them: a page could not keep its place.
 */
export function svgSize(svg: string): { width: number; height: number } {
	const [root = ''] = /<svg\b[^>]*>/.exec(svg) ?? [];
	const lengthOf = (name: string) =>
		Number(new RegExp(`\\s${name}="(\\d+(?:\\.\\d+)?)(?:px)?"`).exec(root)?.[1]);
	const size = { width: lengthOf('width'), height: lengthOf('height') };
	if (!(size.width > 0 && size.height > 0)) {
		throw new Error(`An SVG without a width and a height in pixels: ${root.slice(0, 200)}`);
	}
	return size;
}
