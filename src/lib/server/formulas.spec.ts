import katex from 'katex';
import { describe, expect, it } from 'vitest';
import { closeUp, splitFormulas, tieFormulas } from './formulas.ts';

const formula = (tex: string) => katex.renderToString(tex);
const x = formula('x');
const long = formula('x_1 + x_2 + x_3 + x_4 + x_5 = 1');

it('splitFormulas cuts at the ends of whole formulas', () => {
	const root = formula('\\sqrt{\\frac{a}{b}}');
	expect(splitFormulas(`<p>Let ${x} and ${root}</p>`)).toEqual([
		'<p>Let ',
		x,
		' and ',
		root,
		'</p>'
	]);
	expect(splitFormulas('<p>None.</p>')).toEqual(['<p>None.</p>']);
});

describe('closeUp', () => {
	// was: "is divisible by n ." in every tenth text
	it('takes away the space before the mark that ends a sentence or a clause', () => {
		for (const mark of ['.', ',', ';', ':', '?', '!']) {
			expect(closeUp(`<p>Let ${x} ${mark} Then ${x} ${mark}</p>`, 'en')).toBe(
				`<p>Let ${x}${mark} Then ${x}${mark}</p>`
			);
		}
		expect(closeUp(`(so ${x} .)`, 'en')).toBe(`(so ${x}.)`);
	});

	it('leaves every other space', () => {
		for (const text of [
			`${x} is . and`,
			`one . ${x}`,
			`${x} ... ${x}`,
			`as ${x} : ${x}`,
			`${x} .5`,
			`<p>${x}</p> . <p>`
		]) {
			expect(closeUp(text, 'en')).toBe(text);
		}
		expect(closeUp(`Soit ${x} : ${x} ? Puis ${x} .`, 'fr')).toBe(`Soit ${x} : ${x} ? Puis ${x}.`);
	});
});

describe('tieFormulas', () => {
	const tied = (text: string) => `<span class="vo-tied">${text}</span>`;

	// was: on a phone a line began with the full stop of the one before
	it('ties a formula to the marks and the ending written on to it', () => {
		for (const ending of ['.', ',', ')', '?', '-gon', 'th', '-gon,', ').', '،']) {
			expect(tieFormulas(`<p>Let ${x}${ending} Then</p>`)).toBe(
				`<p>Let ${tied(x + ending)} Then</p>`
			);
		}
		const short = formula('a + b = c');
		expect(tieFormulas(`if ${short}.`)).toBe(`if ${tied(`${short}.`)}`);
		expect(tieFormulas(`Let (${x}) and “${x}”`)).toBe(
			`Let ${tied(`(${x})`)} and ${tied(`“${x}”`)}`
		);
	});

	it('takes the marks into the last part of a long formula, which may break before it', () => {
		const html = tieFormulas(`<p>Let ${long}, then</p>`);
		expect(html).toMatch(/<mtext>,<\/mtext><\/mrow><annotation/);
		expect(html).toMatch(/1<\/span>,<\/span><\/span><\/span> then<\/p>$/);
		expect(html).not.toContain('vo-tied');
		// what the formula itself says is as it was
		expect(html.replace('<mtext>,</mtext>', '').replace('1</span>,<', '1</span><')).toBe(
			`<p>Let ${long} then</p>`
		);
	});

	it('leaves a formula alone that stands by itself or may have to break', () => {
		for (const text of [
			`<p>Let ${x} be</p>`,
			`<p>${x}</p>`,
			`<em>${x}</em>`,
			`a long ${long} and more`,
			// a script without spaces between its words
			`求所有的${x}使得`,
			`${x}&nbsp;m`
		]) {
			expect(tieFormulas(text)).toBe(text);
		}
	});
});
