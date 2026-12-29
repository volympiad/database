import { describe, expect, it } from 'vitest';
import { addBreakpoints, isChoiceLine, renderTex, splitProse } from './tex.ts';

// was: on a phone the answer options were one unbreakable KaTeX line and the last ones were off
// screen
describe('answer options can wrap', () => {
	it('marks every top-level quad as a place where the line may break', () => {
		expect(addBreakpoints('a\\qquad b\\quad c')).toBe(
			'a\\qquad\\allowbreak  b\\quad\\allowbreak  c'
		);
		// not at the end of the formula, where there is nothing to break before
		expect(addBreakpoints('a\\qquad b\\qquad')).toBe('a\\qquad\\allowbreak  b\\qquad');
		expect(addBreakpoints('a\\qquad ')).toBe('a\\qquad ');
		// not inside a group, an environment or a delimiter pair
		for (const nested of [
			'\\text{a\\qquad b}',
			'\\frac{a\\quad b}{c}',
			'\\begin{array}{cc}a\\qquad b\\end{array}',
			'\\left(a\\qquad b\\right)',
			'x^2+y^2',
			'\\{a\\}'
		]) {
			expect(addBreakpoints(nested)).toBe(nested);
		}
		expect(addBreakpoints('\\left(a\\right)\\qquad b')).toBe(
			'\\left(a\\right)\\qquad\\allowbreak  b'
		);
		expect(addBreakpoints('\\{a\\}\\quad b')).toBe('\\{a\\}\\quad\\allowbreak  b');
	});

	it('recognises the option line in every spelling the wiki uses', () => {
		for (const line of [
			'\\textbf{(A)}\\ 1\\qquad\\textbf{(B)}\\ 2\\qquad\\textbf{(C)}\\ 3',
			'\\mathrm{(A) \\ }1\\qquad\\mathrm{(B) \\ }2\\qquad\\mathrm{(C) \\ }3',
			'(\\mathrm {A}) \\ 1 \\qquad (\\mathrm {B}) \\ 2 \\qquad (\\mathrm {C})\\ 3',
			'\\text {(A) }1 \\qquad \\text {(B) }2 \\qquad \\text {(C) }3',
			'(A)\\ 1 \\quad (B)\\ 2 \\quad (C)\\ 3'
		]) {
			expect(isChoiceLine(line), line).toBe(true);
		}
		expect(isChoiceLine('f(A)+f(B)=1')).toBe(false);
		expect(isChoiceLine('x^2+y^2=z^2')).toBe(false);
	});

	it('splits a formula of sentences into prose and the mathematics between', () => {
		expect(
			splitProse(
				'\\textbf{(A)}\\ \\text{The temperature was cooler than } 80^{\\circ} \\text{F and it was not sunny.}'
			)
		).toEqual([
			{ kind: 'math', tex: '\\textbf{(A)}\\ ' },
			{ kind: 'text', value: 'The temperature was cooler than ' },
			{ kind: 'math', tex: ' 80^{\\circ} ' },
			{ kind: 'text', value: 'F and it was not sunny.' }
		]);
	});

	it('leaves labels, units and anything that is not plain words inside the formula', () => {
		for (const tex of [
			'5 \\text{ cm} + 3 \\text{ cm}',
			'\\textbf{(A)}\\ 12 \\text{ square units}',
			// attached to mathematics
			'x_\\text{the largest possible value}',
			'\\text{the largest possible value}^2',
			// not at the top level
			'\\frac{\\text{number of favourable outcomes}}{\\text{number of outcomes}}',
			'\\begin{array}{c}\\text{a rather long heading of a column}\\end{array}',
			// holds more than words
			'\\text{the value of $x$ that is the largest}',
			'\\text{a \\textbf{bold} claim that is long enough}'
		]) {
			expect(splitProse(tex), tex).toBeNull();
		}
	});
});

describe('renderTex', () => {
	it('says whether KaTeX rendered the formula', () => {
		const fine = renderTex('x^2', false);
		expect(fine.rendered).toBe(true);
		expect(fine.html).toMatch(/^<span class="katex">/);
		// an unknown command and a parse error are both failures, in either mode
		for (const tex of ['\\nosuchcommand{3}', '\\frac{1}{']) {
			expect(renderTex(tex, false).rendered, tex).toBe(false);
			expect(renderTex(tex, true).rendered, tex).toBe(false);
		}
	});
});
