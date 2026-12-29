import { describe, expect, it } from 'vitest';
import { createConversionLog } from './conversion-log.ts';
import { statementDefect } from './defects.ts';
import { convertStatement } from './sanitise.ts';

const latex = (alt: string, cls = 'latex') =>
	`<img src="//latex.example/x.png" class="${cls}" alt="${alt.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" width="10" height="10">`;

/** A statement converted on its own, with a log nobody reads. */
const convert = (content: string | null) => convertStatement(content, createConversionLog());

describe('convertStatement', () => {
	it('renders formula images with KaTeX and keeps the TeX as source', () => {
		const result = convert(`<p>Let ${latex('$x^2$')} be given.</p>`)!;
		expect(result.html).toMatch(/^<p>Let <span class="katex">/);
		expect(result.html).not.toContain('<img');
		expect(result.html).not.toContain('katex-error');
		expect(result.source).toBe('Let $x^2$ be given.');
	});

	it('renders centred formulas in display mode', () => {
		const result = convert(`<p>${latex('\\[a+b\\]', 'latexcenter')}</p>`)!;
		expect(result.html).toContain('katex-display');
		expect(result.source).toBe('$$a+b$$');
	});

	it('reads a bare dollar inside a formula as currency', () => {
		// the wiki turned "\$24.50" into "$24.50" inside the image alt
		const result = convert(`<p>It costs ${latex('$$24.50$')}.</p>`)!;
		expect(result.html).not.toContain('katex-error');
		expect(visibleText(result.html)).toContain('$24.50');
	});

	it('keeps a dollar sign in plain text as text', () => {
		const result = convert('<p>Tickets cost $5 and $7.50 each.</p>')!;
		expect(result.html).toBe('<p>Tickets cost $5 and $7.50 each.</p>');
		expect(result.source).toBe('Tickets cost \\$5 and \\$7.50 each.');
	});

	it('renders raw \\( .. \\) left in the text', () => {
		const result = convert('<p>Let \\(O=(0,0)\\) be the origin.</p>')!;
		expect(result.html).toContain('class="katex"');
		expect(result.source).toBe('Let $O=(0,0)$ be the origin.');
	});

	it('converts tabular to an array with text cells', () => {
		const result = convert(
			`<p>${latex('\\[\\begin{tabular}{c|c} Player & Result \\\\ \\hline Lola & 1 \\end{tabular}\\]', 'latexcenter')}</p>`
		)!;
		expect(result.html).not.toContain('katex-error');
		expect(visibleText(result.html)).toContain('Player');
	});

	it('turns an Asymptote image into a figure placeholder outside the paragraph', () => {
		const result = convert(
			`<p>See the diagram. ${latex('[asy] draw((0,0)--(1,1)); [/asy]', 'latexcenter')} What is x?</p>`
		)!;
		expect(result.html).toMatch(
			/^<p>See the diagram\.<\/p><figure data-asset="[0-9a-f]{16}"><\/figure><p>What is x\?<\/p>$/
		);
		expect(result.assets).toEqual([{ id: expect.any(String), kind: 'asymptote', alt: 'Diagram' }]);
		expect(result.source).toContain('[figure]');
	});

	it('gives identical diagrams the same asset id', () => {
		const a = convert(`<p>${latex('[asy] dot((0,0)); [/asy]', 'latexcenter')}</p>`)!;
		const b = convert(`<p>x ${latex('[asy] dot((0,0)); [/asy]', 'latexcenter')}</p>`)!;
		expect(a.assets[0].id).toBe(b.assets[0].id);
	});

	it('never passes a hot-linked image through', () => {
		const result = convert(
			'<p>Figure:</p><p><a href="/wiki/File:x.png" class="image"><img alt="x.png" src="https://wiki-images.example//a/b/x.png" width="10" height="10"></a></p>'
		)!;
		expect(result.html).toMatch(/^<p>Figure:<\/p><figure data-asset="[0-9a-f]{16}"><\/figure>$/);
		expect(result.assets[0].kind).toBe('image');
		expect(result.html).not.toContain('wiki-images');
	});

	it('strips scripts, event handlers, styles, links and unknown tags', () => {
		const result = convert(
			'<p onclick="steal()" style="color:red">Hi <script>alert(1)</script><a href="javascript:alert(1)">there</a> ' +
				'<span class="mw-x"><b>bold</b></span><iframe src="https://evil.example"></iframe>' +
				'<img src="x" onerror="alert(1)"></p><style>p{}</style>'
		)!;
		expect(result.html).toMatch(
			/^<p>Hi there <strong>bold<\/strong><\/p><figure data-asset="[0-9a-f]{16}"><\/figure>$/
		);
		for (const bad of [
			'script',
			'onclick',
			'onerror',
			'style',
			'href',
			'javascript',
			'iframe',
			'evil',
			'class="mw'
		]) {
			expect(result.html).not.toContain(bad);
		}
	});

	it('unwraps a tag named like a property of Object.prototype, as any unknown tag', () => {
		// was: the allowlist was a plain object, so `constructor` and `__proto__` were "allowed"
		const result = convert(
			'<p>a <constructor onclick="x()">b</constructor> <toString>c</toString> ' +
				'<hasOwnProperty>d</hasOwnProperty> <valueOf>e</valueOf></p>'
		)!;
		expect(result.html).toBe('<p>a b c d e</p>');
		// `__proto__` is not a tag name to an HTML parser: it arrives as text and leaves escaped
		expect(convert('<p>a <__proto__ onclick="x()">b</__proto__> c</p>')!.html).toBe(
			'<p>a &lt;__proto__ onclick="x()"&gt;b c</p>'
		);
	});

	it('escapes text', () => {
		const result = convert('<p>If a &lt; b &amp; b &gt; c then...</p>')!;
		expect(result.html).toBe('<p>If a &lt; b &amp; b &gt; c then...</p>');
	});

	it('keeps lists and tables, with only span attributes', () => {
		const result = convert(
			'<ul><li>one</li></ul><table><tbody><tr><td colspan="2" style="x" onclick="y">a</td></tr></tbody></table><center>mid</center>'
		)!;
		expect(result.html).toBe(
			'<ul><li>one</li></ul><table><tbody><tr><td colspan="2">a</td></tr></tbody></table><div class="vo-center">mid</div>'
		);
	});

	it('reports an empty statement and the wiki navigation box as missing', () => {
		expect(convert(null)).toBeNull();
		expect(convert('<p><br>\n</p>')).toBeNull();
		expect(convert('<table><tr><td>Preceded by<br>Problem 10</td></tr></table>')).toBeNull();
	});

	it('records the source of every figure in the log of the run', () => {
		const log = createConversionLog();
		const result = convertStatement(
			`<p>${latex('[asy] dot((0,0)); [/asy]', 'latexcenter')}</p><p><img src="//wiki-images.example/x.png"></p>`,
			log
		)!;
		expect(result.assets.map((asset) => log.assetSources.get(asset.id))).toEqual([
			{ kind: 'asymptote', source: 'dot((0,0));' },
			{ kind: 'image', source: 'https://wiki-images.example/x.png' }
		]);
	});
});

// was: on a phone the answer options were one unbreakable KaTeX line and the last ones were off
// screen
describe('answer options can wrap', () => {
	const CHOICES =
		'$\\textbf{(A)}\\ 0\\qquad\\textbf{(B)}\\ 1\\qquad\\textbf{(C)}\\ 2\\qquad\\textbf{(D)}\\ 3\\qquad\\textbf{(E)}\\ 4$';

	it('renders the options as separately breakable pieces', () => {
		const result = convert(`<p>${latex(CHOICES)}</p>`)!;
		expect(result.texErrors).toBe(0);
		// KaTeX can only break a line between its "base" boxes: one per option
		expect(result.html.match(/class="katex-base"/g)).toHaveLength(5);
		expect(result.html.match(/class="mspace allowbreak"/g)).toHaveLength(4);
		for (const label of ['(A)', '(B)', '(C)', '(D)', '(E)']) {
			expect(visibleText(result.html)).toContain(label);
		}
		// the TeX kept for search is the author's, without our break marks
		expect(result.source).toBe(CHOICES);
	});

	it('sets a centred option line as a wrapping line, not as a display formula', () => {
		const result = convert(`<p>${latex(CHOICES, 'latexcenter')}</p>`)!;
		expect(result.html).toMatch(/^<p><span class="vo-choices"><span class="katex">/);
		expect(result.html).not.toContain('katex-display');
		expect(result.html.match(/class="katex-base"/g)).toHaveLength(5);
		// other centred formulas stay display formulas
		const other = convert(`<p>${latex('$$a+b\\qquad c$$')}</p>`)!;
		expect(other.html).toContain('katex-display');
		expect(other.html).not.toContain('vo-choices');
	});

	it('moves sentences out of a formula so that they wrap as text', () => {
		const option =
			'$\\textbf{(A)}\\ \\text{The temperature was cooler than } 80^{\\circ} \\text{F and it was not sunny.}$';
		const result = convert(`<p>${latex(option)}</p>`)!;
		expect(result.texErrors).toBe(0);
		// the words are plain HTML text between two formulas, no longer inside KaTeX
		expect(result.html).toMatch(
			/<\/span>The temperature was cooler than <span class="katex">.*<\/span>F and it was not sunny\.<\/p>$/
		);
		expect(result.source).toBe(option);
	});

	it('turns the line breaks of a formula of sentences into line breaks', () => {
		const result = convert(
			`<p>${latex('$\\textbf{(A)}\\ \\text{She rounds all three numbers up.}\\\\ \\qquad\\textbf{(B)}\\ \\text{She rounds } a \\text{ and } b \\text{ up.}$')}</p>`
		)!;
		expect(result.texErrors).toBe(0);
		expect(result.html).toContain('She rounds all three numbers up.<br>');
		// once a formula is a sentence, its short words are text too
		expect(result.html).toMatch(/<\/span>She rounds <span class="katex">/);
		expect(result.html).toMatch(/<\/span> and <span class="katex">/);
		expect(result.html).toMatch(/<\/span> up\.<\/p>$/);
	});

	it('falls back to one formula when a piece is not a formula on its own', () => {
		// "\\left(" opens before the sentence and closes after it
		const result = convert(
			`<p>${latex('$\\big( \\text{the sum of all of the numbers} \\big) \\over 2$')}</p>`
		)!;
		expect(result.texErrors).toBe(0);
		expect(result.html).toContain('class="katex"');
	});
});

// was: KaTeX printed commands it does not know as red source text and the build reported
// "0 KaTeX errors"
describe('formulas KaTeX cannot render', () => {
	it('renders the commands the legacy rows use and KaTeX lacks', () => {
		for (const [tex, shown] of [
			['$\\mathdollar 4.15$', '$4.15'],
			['$4\\cent$', '4¢'],
			['$\\textbf{(A)}\\mbox{ }36\\qquad\\textbf{(B)}\\mbox{ }42$', '(A)\u00a036'],
			[
				'$\\setlength{\\tabcolsep}{0.5mm}\\begin{array}{cccc}&T & W & O\\\\ +&T & W & O\\\\ \\hline F& O & U & R\\end{array}$',
				// an array is laid out column by column
				'TTO'
			],
			['$\\setlength\\tabcolsep{1pt}x+1$', 'x+1']
		]) {
			const result = convert(`<p>${latex(tex)}</p>`)!;
			expect(result.texErrors, tex).toBe(0);
			expect(result.html, tex).not.toContain('katex-error');
			expect(result.html, tex).not.toContain('#cc0000');
			expect(visibleText(result.html), tex).toContain(shown);
			expect(visibleText(result.html), tex).not.toMatch(/\\[a-z]/);
			expect(statementDefect(result, null)).toBeNull();
		}
	});

	it('counts an unknown command as an error and keeps the statement off the page', () => {
		const log = createConversionLog();
		const result = convertStatement(
			`<p>Let ${latex('$x^2$')} and ${latex('$\\nosuchcommand{3}$')} and ${latex('$\\frac{1}{$')}.</p>`,
			log
		)!;
		expect(result.texErrors).toBe(2);
		expect(log.katexErrors).toBe(2);
		expect(log.formulas).toBe(3);
		expect(log.katexErrorSamples).toEqual(['\\nosuchcommand{3}', '\\frac{1}{']);
		expect(statementDefect(result, null)).toBe('unrenderable_formula');
		// a later, clean statement starts from zero, while the log of the run keeps counting
		expect(convertStatement(`<p>${latex('$x^2$')}</p>`, log)!.texErrors).toBe(0);
		expect(log.katexErrors).toBe(2);
		expect(log.formulas).toBe(4);
	});
});

/** Text content of an HTML fragment, without the MathML copy KaTeX adds for screen readers. */
function visibleText(html: string): string {
	return html
		.replace(/<span class="katex-mathml">[\s\S]*?<\/math><\/span>/g, '')
		.replace(/<[^>]+>/g, '');
}
