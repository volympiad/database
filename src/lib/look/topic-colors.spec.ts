/**
 * The marks of the four subjects against every ground they stand on: at least 3:1 (WCAG 1.4.11), and 4.5:1 for
 * those whose color text may have (1.4.3).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

/** The value of a token on an element with this selector; what it does not set is as in `:root`. */
function colorOf(selector: string, name: string): string {
	const rules = [selector, ':root'].map(
		(wanted) => css.split('\n}').find((rule) => rule.includes(`\n${wanted} {`)) ?? ''
	);
	const value = rules.map((rule) => rule.match(`--${name}: ([^;]+);`)?.[1]).find(Boolean);
	if (!value) throw new Error(`there is no color --${name}`);
	const other = value.match(/^var\(--([\w-]+)\)$/)?.[1];
	return other ? colorOf(selector, other) : value;
}

function luminance(hex: string): number {
	const digits = hex.length === 4 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1);
	const [r, g, b] = [0, 2, 4].map((at) => {
		const part = parseInt(digits.slice(at, at + 2), 16) / 255;
		return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
	const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (light + 0.05) / (dark + 0.05);
}

describe.each([':root', '.dark'])('the colors of the subjects in %s', (theme) => {
	const color = (name: string) => colorOf(theme, name);

	it('are red for algebra, yellow for combinatorics, green for geometry and blue for number theory', () => {
		const subjects = ['algebra', 'combinatorics', 'geometry', 'number-theory'];
		expect(subjects.map((subject) => color(`topic-${subject}`))).toEqual(
			['red', 'yellow', 'green', 'blue'].map(color)
		);
	});

	it('are seen on the page, on a menu and on the gray below the pointer', () => {
		for (const ground of ['background', 'popover', 'muted'].map(color)) {
			// yellow on white is seen by the line around it, and is never the color of text
			for (const sign of [
				'topic-algebra',
				'topic-geometry',
				'topic-number-theory',
				'yellow-edge'
			]) {
				expect(contrast(color(sign), ground), `${sign} on ${ground}`).toBeGreaterThanOrEqual(3);
			}
		}
		for (const text of ['topic-algebra', 'topic-geometry', 'topic-number-theory']) {
			expect(contrast(color(text), color('background')), text).toBeGreaterThanOrEqual(4.5);
		}
	});
});
