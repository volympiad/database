import { describe, expect, it } from 'vitest';
import { convertAnswer } from './answers.ts';
import { createConversionLog } from './conversion-log.ts';
import { statementDefect } from './defects.ts';
import { convertStatement } from './sanitise.ts';

const latex = (alt: string, cls = 'latex') =>
	`<img src="//latex.example/x.png" class="${cls}" alt="${alt.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" width="10" height="10">`;

/** A statement converted on its own, with a log nobody reads. */
const convert = (content: string | null) => convertStatement(content, createConversionLog());

// was: three legacy rows whose "statement" is something else were displayed in full, one of them
// with its answer
describe('statementDefect', () => {
	const key = (letter: string) => convertAnswer({ type: 'select:single', value: letter });

	it('flags a row that only points at another paper', () => {
		for (const html of [
			'<p>Also refer to the 2007 AMC 10B #25 (same problem)</p>',
			'<p>This problem is also problem number 5 on the 2015 AMC 10B, just with different names.</p><p>This is the link.</p>'
		]) {
			expect(statementDefect(convert(html)!, key('b')), html).toBe('cross_reference');
		}
	});

	it('flags a solution filed as the statement: it boxes a choice', () => {
		const solution = convert(
			`<p>There are ${latex('$2$')} ways to place the remaining ${latex('$\\text{As}$')} for a total of ${latex('$(2)(2)(1) = \\boxed{\\textbf{(C)}\\ 4}$')}.</p>`
		)!;
		expect(statementDefect(solution, key('c'))).toBe('answer_in_statement');
		// whatever the key says, and without one
		expect(statementDefect(solution, key('a'))).toBe('answer_in_statement');
		expect(statementDefect(solution, null)).toBe('answer_in_statement');
		for (const boxed of ['\\boxed{(B)}', '\\boxed{\\mathrm{(D)}\\ 12}', '\\fbox{(\\textbf{E})}']) {
			expect(statementDefect(conversionOf(`So the answer is $${boxed}$.`), null), boxed).toBe(
				'answer_in_statement'
			);
		}
	});

	it('flags a boxed value that equals the integer key', () => {
		const answer = convertAnswer({ type: 'number:integer', value: '080' });
		expect(statementDefect(conversionOf('Hence $m+n=\\boxed{080}$.'), answer)).toBe(
			'answer_in_statement'
		);
		expect(statementDefect(conversionOf('Hence $m+n=\\boxed{\\textbf{80}}$.'), answer)).toBe(
			'answer_in_statement'
		);
		expect(statementDefect(conversionOf('Hence $\\boxed{81}$ ...'), answer)).toBeNull();
	});

	it('leaves real statements alone', () => {
		for (const [source, answer] of [
			// 2007 AMC 8 #10 defines an operation written as a box
			[
				'For any positive integer $n$, define $\\boxed{n}$ to be the sum of the positive factors of $n$. Find $\\boxed{\\boxed{11}}$ .\n\n$\\textbf{(A)}\\ 13 \\qquad \\textbf{(B)}\\ 20 \\qquad \\textbf{(C)}\\ 24 \\qquad \\textbf{(D)}\\ 28 \\qquad \\textbf{(E)}\\ 30$',
				key('d')
			],
			['Find the least odd prime factor of $2019^8+1$.', null],
			['Which of the following equations does NOT have a solution?', key('b')],
			// mentions a paper, but is long enough to be a problem and has no pointer wording
			[
				'The 2007 AMC 10 will be scored by awarding 6 points for each correct response. How many points?',
				key('a')
			],
			['Refer to the figure. What is the area of the same problem set?\n\n[figure]', key('a')]
		] as const) {
			expect(statementDefect(conversionOf(source), answer), source).toBeNull();
		}
	});
});

/** A conversion as `statementDefect` reads it, for a statement given as its text source. */
function conversionOf(source: string) {
	return { source, texErrors: 0 };
}
