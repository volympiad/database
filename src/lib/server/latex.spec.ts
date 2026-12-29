import { describe, expect, it } from 'vitest';
import { listToLatex, toLatex } from './latex.ts';

const latex = (body: string) => toLatex({ body, options: [] });

describe('toLatex', () => {
	it('leaves formulas as they are', () => {
		for (const formula of [
			'$a_1 * b_1 * c_1$',
			'$$\n|A| \\cdot |B| = 5\\%\n$$',
			'\\[ x_1 & y \\]',
			'\\begin{align*} a_1 &= 2 \\\\ b &= 3 \\end{align*}'
		]) {
			expect(latex(`Find ${formula} now.`)).toBe(`Find ${formula} now.`);
		}
	});

	it('writes emphasis as commands, also around a formula', () => {
		expect(latex('**Note:** a number is *nice* if **$x_1$ is even**.')).toBe(
			'\\textbf{Note:} a number is \\textit{nice} if \\textbf{$x_1$ is even}.'
		);
		expect(latex('Find $a*b$ and $c*d$.')).toBe('Find $a*b$ and $c*d$.');
		for (const text of ['Given (*) and $x$, prove (*).', '3 * 6 * 5', '*one\n\ntwo*']) {
			expect(latex(text)).toBe(text);
		}
	});

	// "50% of them" would end the line at the percent sign
	it('escapes what LaTeX would read as a command, once', () => {
		expect(latex('50% of A & B, item #3, a_b')).toBe('50\\% of A \\& B, item \\#3, a\\_b');
		expect(latex('50\\% for \\$5')).toBe('50\\% for \\$5');
		expect(latex('3 \\* 4')).toBe('3 * 4');
	});

	it('writes lists as lists, with the lines that belong to an item', () => {
		expect(latex('Such that:\n\n1. The first\ngoes on.\n2. The second.\n\nFind $n$.')).toBe(
			'Such that:\n\n\\begin{enumerate}\n  \\item The first\ngoes on.\n  \\item The second.\n\\end{enumerate}\n\nFind $n$.'
		);
		expect(latex('- one\n\n- two')).toBe(
			'\\begin{itemize}\n  \\item one\n\n  \\item two\n\\end{itemize}'
		);
	});

	it('says where a figure belongs', () => {
		expect(latex('See below.\n\n![](figure:f-4c1d51ce67d8)')).toBe('See below.\n\n[figure]');
	});

	it('ends a line where the text does, and never before or after a paragraph', () => {
		expect(latex('(a) Let $x=1$.<br>\nFind $y$.')).toBe('(a) Let $x=1$. \\\\\nFind $y$.');
		expect(latex('One<br />two<br>\n\n<br>\nThree<br>')).toBe('One \\\\\ntwo\n\nThree');
		expect(latex('One<br><br>two')).toBe('One\n\ntwo');
		// "\\[" begins a length
		expect(latex('See<br>\n![](figure:f-4c1d51ce67d8)')).toBe('See \\\\{}\n[figure]');
	});

	it('writes the tags of a text as commands', () => {
		expect(latex('the 1<sup>st</sup> of a<sub>n</sub>')).toBe(
			'the 1\\textsuperscript{st} of a\\textsubscript{n}'
		);
		expect(latex('is *<u>not</u>* true, as in <tt>TH</tt>')).toBe(
			'is \\textit{\\underline{not}} true, as in \\texttt{TH}'
		);
		// a relation is no tag
		expect(latex('if a<u and b>1')).toBe('if a<u and b>1');
	});

	it('writes a table as one, its cells set as they were', () => {
		expect(
			latex(
				'As shown.\n\n| Way<br> to go | *Share* |\n| --- | :-: |\n| Walk & run | 50% |\n| Bus | $|x|$ |\n\nFind $x$.'
			)
		).toBe(
			[
				'As shown.\n',
				'\\begin{tabular}{|l|c|}',
				'  \\hline',
				'  \\shortstack{Way \\\\ to go} & \\textit{Share} \\\\ \\hline',
				'  Walk \\& run & 50\\% \\\\ \\hline',
				'  Bus & $|x|$ \\\\ \\hline',
				'\\end{tabular}',
				'\nFind $x$.'
			].join('\n')
		);
		// without a head
		expect(latex('|  |  |\n|---|--:|\n| Row 1 | 2 |')).toBe(
			'\\begin{tabular}{|l|r|}\n  \\hline\n  Row 1 & 2 \\\\ \\hline\n\\end{tabular}'
		);
	});

	it('writes code as code, and a quotation as one', () => {
		expect(latex('`swap(1,4)` of `a_b^{2}`, and ``so`` on')).toBe(
			'\\texttt{swap(1,4)} of \\texttt{a\\_b\\textasciicircum{}\\{2\\}}, and ``so`` on'
		);
		expect(latex('Run\n\n```\nRepeat 5% of $n$:\n    swap(1)\n```\n\nnow.')).toBe(
			'Run\n\n\\begin{verbatim}\nRepeat 5% of $n$:\n    swap(1)\n\\end{verbatim}\n\nnow.'
		);
		expect(latex('Recall:\n\n> *Fact*: $x\n> 2$\n> holds.\n\nProve it.')).toBe(
			'Recall:\n\n\\begin{quote}\n\\textit{Fact}: $x\n> 2$\nholds.\n\\end{quote}\n\nProve it.'
		);
	});

	it('sets the options in a line below the text', () => {
		const labels = ['A', 'B', 'C'];
		const withOptions = (bodies: (string | null)[]) =>
			toLatex({
				body: 'Pick one.',
				options: labels.map((label, i) => ({ label, body: bodies[i] }))
			});
		expect(withOptions(['$1$', '50%', null])).toBe(
			'Pick one.\n\n\\textbf{(A)} $1$ \\qquad \\textbf{(B)} 50\\% \\qquad \\textbf{(C)}'
		);
		expect(withOptions([null, null, null])).toBe('Pick one.');
	});
});

describe('listToLatex', () => {
	const source = (body: string) => ({ body, options: [] });

	it('has every problem at its number', () => {
		const items = [
			{ label: 'A1', source: source('Find $x$.') },
			{ label: null, source: source('Prove *it*.') }
		];
		expect(listToLatex(items)).toBe(
			'\\begin{enumerate}\n\\item[A1.] Find $x$.\n\n\\item Prove \\textit{it}.\n\\end{enumerate}'
		);
	});

	it('keeps a text that begins with a bracket from being read as a number', () => {
		expect(listToLatex([{ label: null, source: source('[Hard] Go.') }])).toContain(
			'\\item{} [Hard] Go.'
		);
	});
});
