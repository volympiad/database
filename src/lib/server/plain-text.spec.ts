import katex from 'katex';
import { expect, it } from 'vitest';
import { plainText } from './plain-text.ts';

const html = (text: string) =>
	text.replace(/\$([^$]+)\$/g, (_, tex: string) => katex.renderToString(tex));
const read = (text: string, limit = 500) => plainText(html(text), limit);

it.each([
	['a^2 + b^2', 'a² + b²'],
	['2^{n-1}', '2ⁿ⁻¹'],
	['x^{ab}', 'x^(ab)'],
	['x^p', 'x^p'],
	['a_1, a_{10}', 'a₁, a₁₀'],
	['x_{AB}', 'x_(AB)'],
	['a_1^2', 'a₁²'],
	['\\frac{a^2+b^2}{ab+1}', '(a² + b²)/(ab + 1)'],
	['\\frac12', '1/2'],
	['\\sqrt{2}', '√2'],
	['\\sqrt{x+1}', '√(x + 1)'],
	['\\sqrt[3]{x}', '³√x'],
	['60^\\circ', '60°'],
	['\\overline{AB}', 'AB'],
	['f:\\mathbb{Z}\\to\\mathbb{Z}', 'f: Z → Z'],
	['-1 \\le x < 3', '−1 ≤ x < 3'],
	['\\sin x', 'sin x'],
	['\\triangle ABC', '△ABC']
])('writes %s as one types it', (tex, typed) => {
	expect(read(`$${tex}$`)).toBe(typed);
});

it('has the words without their markup, and a gap where a block ended', () => {
	expect(read('<p>An <em>n</em>-gon.</p><p>Find $n$.</p>')).toBe('An n-gon. Find n.');
	expect(read('<p>If 1 &lt; 2 &amp; so on</p>')).toBe('If 1 < 2 & so on');
	expect(read('<figure><img src="x" alt="A"></figure><p>Text.</p>')).toBe('Text.');
});

it('ends at a word where it has to end', () => {
	expect(read('<p>One two, three four.</p>', 10)).toBe('One two…');
	expect(read('<p>One two</p>', 7)).toBe('One two');
});
