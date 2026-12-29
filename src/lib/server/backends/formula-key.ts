/**
 * A formula without what differs between two ways to write it, to look for one inside another. The
 * twin of `vodb.formula_key()` in `../data/schema/v2.sql`, rule for rule: `postgres.pg.ts` compares them. Pure.
 */
const RULES: [RegExp, string][] = [
	// one sign for each meaning; the name of a command ends where the letters do, so spaces go after these
	[/\\(?:cdot|times|ast)(?![a-z])|[·×∙]/g, '*'],
	[/\\(?:leqslant|leq|le)(?![a-z])|≤/g, '<='],
	[/\\(?:geqslant|geq|ge)(?![a-z])|≥/g, '>='],
	[/\\(?:neq|ne)(?![a-z])|≠|!=/g, '<>'],
	[/\\[lc]?dots(?![a-z])|…/g, '...'],
	[/\\over(?![a-z])/g, '/'],
	[/[−–]/g, '-'],
	[/²/g, '^2'],
	[/³/g, '^3'],
	[/⁴/g, '^4'],
	[/ⁿ/g, '^n'],
	[/√/g, 'sqrt'],
	[/π/g, 'pi'],
	// what sets a size, a font or a space
	[
		/\\(?:left|right|bigg?[lrm]?|displaystyle|textstyle|limits|qquad|quad|mathrm|mathbf|mathit|operatorname|text|rm)(?![a-z])|\\[ ,;:!]|[$~\s]/g,
		''
	],
	[/(\d)\{?,\}?(?=\d{3}(?!\d))/g, '$1'],
	// "3x3" is a size
	[/(\d)x(?=\d)/g, '$1*'],
	// a fraction, and the same with a stroke
	[/\\[dtc]?frac(\{[^{}]*\}|\d)(?=[^{}])/g, '$1/'],
	[/\\[dt]?binom(\{[^{}]*\}|\d)/g, '$1choose'],
	[/\}\{/g, '/'],
	[/\{([-+]?[^-+*/=<>{}]*)\}/g, '$1'],
	[/\\[dtc]?frac\{([^{}]*)\}/g, '$1'],
	// 2^{n-1} is not 2^n-1: an exponent of several parts keeps its bounds, the inner before the outer
	[/\^[{(]([^{}()]+[-+*/=<>][^{}()]*)[)}]/g, '^‹$1›'],
	[/\^[{(]([^{}()]*)\(([^{}()]*)\)([^{}()]*)[)}]/g, '^{$1$2$3}'],
	[/\^[{(]([^{}()]+[-+*/=<>][^{}()]*)[)}]/g, '^‹$1›'],
	[/\\[dtc]?frac(?![a-z])|[\][(){}\\]/g, '']
];

/** `\frac{a^{2}+b^{2}}{ab+1}` and `(a^2+b^2)/(ab+1)` are both `a^2+b^2/ab+1`. */
export const formulaKey = (formula: string): string =>
	RULES.reduce((key, [rule, sign]) => key.replace(rule, sign), formula.toLowerCase());

/**
 * Finds a key among formulas, as `formulasOf` gives them. No number is a part of another: n²+1 is not in
 * n²+100.
 */
export function formulaFinder(key: string): (formulas: string) => boolean {
	const literal = key.replace(/[^\p{L}\p{N}]/gu, '\\$&');
	const starts = /^\d/.test(key) ? '(?<![\\d.])' : '';
	const ends = /\d$/.test(key) ? '(?!\\.?\\d)' : '';
	const pattern = new RegExp(starts + literal + ends);
	return (formulas) => pattern.test(formulas);
}

/** The formulas of a TeX text by their keys, "¦" between them, as `vodb.text_formulas` has them. */
export const formulasOf = (text: string): string =>
	formulaKey(
		[...text.replaceAll('\\$', '').matchAll(/\$\$([^$]+)\$\$|\$([^$]+)\$/g)]
			.map(([, display, inline]) => display ?? inline)
			.filter((formula) => /[-+=*/^_<>\\(!]/.test(formula))
			.join('¦')
	);
