import katex from 'katex';
import { describe, expect, it } from 'vitest';
import { excerptOf } from './excerpt.ts';

const formula = (tex: string) => katex.renderToString(tex);
const display = (tex: string) => katex.renderToString(tex, { displayMode: true });
const LONG =
	'Let $n$ be a positive integer and consider all of the ways to write it as a sum '.repeat(3);

it('is the text of the first paragraphs in one line', () => {
	expect(excerptOf('<p>Find all primes.</p>\n<p>Prove\nit.</p>')).toBe(
		'Find all primes. Prove it.'
	);
	expect(excerptOf('<p>A <em>good</em> number<br>is even.</p>')).toBe(
		'A <em>good</em> number is even.'
	);
});

it('ends at a word, says that the sentence goes on, and closes what is open', () => {
	expect(excerptOf('<p>One <strong>two three</strong> four</p>', 9)).toBe(
		'One <strong>two…</strong>'
	);
	expect(excerptOf('<p>Points A &amp; B are fixed</p>', 12)).toBe('Points A…');
	expect(excerptOf(`<p>${LONG}</p>`)).toMatch(/^Let .{120,146}…$/);
	// after a whole sentence there is nothing to go on
	expect(excerptOf('<p>Find all primes. Prove it.</p>', 18)).toBe('Find all primes.');
	// a script without spaces between its words
	expect(excerptOf('<p>求所有的正整数&amp;素数</p>', 5)).toBe('求所有的正…');
	expect(excerptOf('<p>求所有的正整数&amp;素数</p>', 10)).toBe('求所有的正整数…');
});

it('keeps formulas whole, and does not count their copy for screen readers', () => {
	const x = formula('x^2+1');
	expect(excerptOf(`<p>Let ${x} be prime.</p>`, 20)).toBe(`Let ${x} be prime.`);
	expect(excerptOf(`<p>Let ${x} be prime.</p>`, 8)).toBe(`Let ${x}…`);
	expect(excerptOf(`<p>Let ${x} be prime.</p>`, 5)).toBe('Let…');
	// a formula that just fits keeps its full stop
	expect(excerptOf(`<p>Factor ${x}. Then stop.</p>`, 10)).toBe(`Factor ${x}.`);
	// was: "T-…" of "T-meric"
	expect(excerptOf(`<p>A ${formula('n')}-gon is drawn.</p>`, 3)).toBe(`A ${formula('n')}-gon…`);
	// there is nothing else to show
	expect(excerptOf(`<p>${x} is prime.</p>`, 2)).toBe(`${x}…`);
});

describe('a formula set apart', () => {
	// was: "Solve the functional equation", and nothing after it
	it('is drawn into the line, and the text goes on after it', () => {
		const excerpt = excerptOf(
			`<p>Solve the functional equation</p><p>${display('f(x+y)=f(x)')}</p><p>for all reals.</p>`
		);
		expect(excerpt).not.toContain('katex-display');
		expect(excerpt).toMatch(/^Solve the functional equation <span class="katex">/);
		expect(excerpt).toMatch(/<\/span> for all reals\.$/);
	});

	it('ends the excerpt where it is higher than a line', () => {
		const matrix = display('\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}');
		expect(excerptOf(`<p>Find the determinant of</p>${matrix}<p>by hand.</p>`)).toBe(
			'Find the determinant of…'
		);
		expect(excerptOf(`${matrix}<p>Find its determinant.</p>`)).toBe('Find its determinant.');
	});

	// was: an empty row, for a text typeset as one formula of several lines
	it('is shown as it is when there is nothing else', () => {
		const lines = katex.renderToString('\\begin{array}{l}\\text{Find}\\\\x\\end{array}');
		expect(excerptOf(`<p>${lines}</p>`)).toBe(lines);
	});
});

it('leaves out figures, and ends before a table or a list', () => {
	const figure = '<figure class="vo-figure"><img src="/assets/a.svg" alt="a"></figure>';
	expect(excerptOf(`<p>As shown,</p>${figure}<p>what is the area?</p>`)).toBe(
		'As shown, what is the area?'
	);
	expect(excerptOf(figure)).toBe('');
	const list = '<ul><li>(A)</li></ul>';
	expect(excerptOf(`<p>Which of these is the largest one?</p>${list}`)).toBe(
		'Which of these is the largest one?'
	);
	expect(excerptOf(`<p>Compare the numbers</p>${list}<p>below.</p>`)).toBe('Compare the numbers…');
	expect(excerptOf('<table><tr><td>1</td></tr></table><p>Fill it.</p>')).toBe('Fill it.');
});

// was: an empty row in the results for "isosceles" and among the problems of the day
it('reads a list that the text begins with item by item', () => {
	expect(excerptOf('<ul>\n<li>Can a square be split?</li>\n<li>Can a triangle?</li>\n</ul>')).toBe(
		'Can a square be split? Can a triangle?'
	);
	expect(
		excerptOf('<ol><li><p>(a) Prove it.</p></li><li><p>(b) When is it equal?</p></li></ol>', 20)
	).toBe('(a) Prove it. (b)…');
	expect(excerptOf('<ul><li>Which holds?<ul><li>x</li></ul></li></ul>')).toBe('Which holds?');
});
