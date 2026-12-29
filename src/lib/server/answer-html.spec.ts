import { describe, expect, it } from 'vitest';
import { answerHtml } from './answer-html.ts';

/** What a reader sees: without the MathML copy and the tags. */
const shown = (answer: string) =>
	answerHtml(answer)
		.replace(/<math[\s\S]*?<\/math>/g, '')
		.replace(/<[^>]+>/g, '');

describe('answerHtml', () => {
	// was: the page printed "$\frac{1}{4}$"
	it('typesets a formula between any delimiters', () => {
		for (const answer of [
			'$$\\begin{cases}1&\\text{if $k$ is even}\\\\0&\\text{else}\\end{cases}$$',
			'$\\frac{1}{4}$',
			'$$\\frac{1}{4}$$',
			'\\(\\frac{1}{4}\\)'
		]) {
			expect(answerHtml(answer), answer).toMatch(/^<span class="katex">.*<\/span>$/);
			expect(shown(answer), answer).not.toMatch(/[$\\]/);
		}
	});

	it('typesets a formula that has no delimiters', () => {
		for (const answer of [
			'\\frac{2}{5}',
			'n^2-1',
			'2+\\sqrt{5}',
			'n=6 \\text{ or } n=2',
			'PQ=\\sqrt{2}'
		]) {
			expect(answerHtml(answer), answer).toContain('class="katex"');
		}
	});

	it('leaves words and numbers as they are', () => {
		for (const answer of ['C', '80', '1/4', 'n + 1', 'The first player always wins.']) {
			expect(answerHtml(answer)).toBe(answer);
		}
		// a sentence would lose its spaces in a formula
		const sentence = 'Maximum: n^2/2 if n is even';
		expect(answerHtml(sentence)).toBe(sentence);
	});

	it('sets formulas inside a sentence', () => {
		const html = answerHtml('Only $n=2$ and $n=3$.');
		expect(html).toMatch(/^Only <span class="katex">/);
		expect(html.match(/class="katex"/g)).toHaveLength(2);
		expect(html).toMatch(/<\/span>\.$/);
	});

	it('knows a dollar sign from a delimiter', () => {
		expect(answerHtml('\\$24.50')).toBe('$24.50');
		expect(answerHtml('$24.50')).toBe('$24.50');
	});

	it('lets no markup of a key through', () => {
		expect(answerHtml('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;');
		expect(answerHtml('$\\href{javascript:alert(1)}{x}$')).not.toContain('href=');
		expect(answerHtml('$\\undefined{<b>}$')).toBe('<code>\\undefined{&lt;b&gt;}</code>');
	});
});
