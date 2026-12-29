import { expect, it } from 'vitest';
import { svgSize } from './svg-size.ts';

it('reads the size of the drawing off its root element', () => {
	const svg =
		'<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="201.55" height="250" ' +
		'viewBox="0 0 120.93 150"><rect stroke-width="5" width="1" height="2"/></svg>';
	expect(svgSize(svg)).toEqual({ width: 201.55, height: 250 });
});

it('is not content with a file that says no size, or one that is relative', () => {
	expect(() => svgSize('<svg viewBox="0 0 120 150"><rect width="1" height="2"/></svg>')).toThrow(
		/without a width/
	);
	expect(() => svgSize('<svg width="100%" height="100%"></svg>')).toThrow(/without a width/);
	expect(() => svgSize('<html></html>')).toThrow(/without a width/);
});
