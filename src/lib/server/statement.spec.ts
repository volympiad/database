import { describe, expect, it } from 'vitest';
import { optionOf, resolveFigures, withOptions } from './statement.ts';

const html =
	'<p>Look:</p><figure data-asset="aa11"></figure><p>and</p><figure data-asset="bb22"></figure>' +
	'<figure data-asset="aa11"></figure>';

describe('resolveFigures', () => {
	it('turns placeholders into images', () => {
		const out = resolveFigures('<figure data-asset="aa11"></figure>', () => ({
			url: '/assets/aa11.svg',
			alt: 'Diagram',
			kind: 'asymptote',
			width: 120,
			height: 80
		}));
		expect(out).toBe(
			'<figure class="vo-figure" data-kind="asymptote"><img src="/assets/aa11.svg" alt="Diagram" ' +
				'width="120" height="80" loading="lazy" decoding="async"></figure>'
		);
	});

	it('scales a very high figure down and marks a very wide one', () => {
		const figureOf = (width: number, height: number) =>
			resolveFigures('<figure data-asset="aa11"></figure>', () => ({
				url: '/a.png',
				alt: '',
				kind: 'image',
				width,
				height
			}));
		expect(figureOf(400, 1600)).toContain('width="160" height="640"');
		expect(figureOf(400, 640)).toContain('width="400" height="640"');
		expect(figureOf(800, 100)).toMatch(/data-shape="strip".* width="800" height="100"/);
		expect(figureOf(700, 100)).not.toContain('strip');
	});

	it('removes a placeholder whose asset is unknown', () => {
		const out = resolveFigures(html, (id) =>
			id === 'bb22' ? { url: '/assets/bb22.svg', alt: 'Diagram', kind: 'image' } : null
		);
		expect(out).toContain('<p>Look:</p><p>and</p><figure class="vo-figure" data-kind="image">');
		expect(out).not.toContain('data-asset');
	});

	it('says that a diagram is missing where one is known to be lost', () => {
		const out = resolveFigures(
			'<p>As shown.</p><figure data-asset="aa11"></figure>',
			() => 'missing'
		);
		expect(out).toMatch(/^<p>As shown\.<\/p><figure class="vo-figure">\[A diagram .* missing/);
	});

	it('reads the placeholders of the renderer, which carry an alternative text', () => {
		const target = { url: '/a.svg', alt: 'Own', kind: 'image' } as const;
		const out = resolveFigures(
			'<figure data-asset="aa11" data-alt="A &lt; B"></figure>',
			() => target
		);
		expect(out).toContain('alt="Own"');
	});

	it('escapes what it writes into attributes', () => {
		const out = resolveFigures('<figure data-asset="aa11"></figure>', () => ({
			url: 'https://cdn.example/a.svg?x=1&y="2"',
			alt: '<b>"alt"</b>',
			kind: 'image'
		}));
		expect(out).toContain('src="https://cdn.example/a.svg?x=1&amp;y=&quot;2&quot;"');
		expect(out).toContain('alt="&lt;b&gt;&quot;alt&quot;&lt;/b&gt;"');
	});

	it('leaves anything that is not exactly a placeholder alone', () => {
		const other = '<figure data-asset="a b"></figure><figure data-asset="x">text</figure>';
		expect(resolveFigures(other, () => ({ url: '/x', alt: '', kind: 'image' }))).toBe(other);
	});
});

describe('withOptions', () => {
	it('lists the options in the order given, an empty one with its label', () => {
		expect(
			withOptions('<p>Pick.</p>', [
				{ label: 'A', html: '<b>1</b>' },
				{ label: 'B', html: null }
			])
		).toBe(
			'<p>Pick.</p><ul class="vo-options"><li><span class="vo-option-label">(A)</span><div><b>1</b></div></li>' +
				'<li><span class="vo-option-label">(B)</span><div></div></li></ul>'
		);
	});

	it('leaves the statement alone when there are no options or only labels', () => {
		expect(withOptions('<p>Pick.</p>', [])).toBe('<p>Pick.</p>');
		expect(withOptions('<p>Pick.</p>', [{ label: 'A', html: null }])).toBe('<p>Pick.</p>');
	});
});

describe('optionOf', () => {
	const list = withOptions('<p>Pick (B).</p>', [
		{ label: 'A', html: '<ul><li><div>1</div></li></ul>' },
		{ label: 'B', html: '<b>2</b>' },
		{ label: 'C', html: null },
		{ label: 'D', html: '<figure class="vo-figure"></figure>' }
	]);

	it('gives an option back as it was put in', () => {
		expect(optionOf(list, 'A')).toBe('<ul><li><div>1</div></li></ul>');
		expect(optionOf(list, 'B')).toBe('<b>2</b>');
	});

	it('has nothing to say of an option without words, and where there are none', () => {
		for (const label of ['C', 'D', 'E']) expect(optionOf(list, label), label).toBeNull();
		expect(optionOf('<p>Pick (B).</p>', 'B')).toBeNull();
	});
});
