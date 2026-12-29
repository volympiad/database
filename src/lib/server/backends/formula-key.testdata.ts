/** Each line: ways to write one formula. `postgres.pg.ts` asks the database for the same keys. */
export const ONE_FORMULA = [
	[
		'a^2+b^2/ab+1',
		'(a^2+b^2)/(ab+1)',
		'\\frac{a^{2}+b^{2}}{ab+1}',
		'\\dfrac{a^2 + b^2}{ab + 1}',
		'\\left(a^2+b^2\\right)/(ab+1)',
		'\\frac{(a^2+b^2)}{(ab+1)}',
		'{a^2+b^2 \\over ab+1}',
		'(a² + b²) / (ab + 1)'
	],
	['x<=y', 'x \\le y', 'x\\leq y', 'x ≤ y', 'x \\leqslant{y}'],
	['1/2', '\\frac12', '\\frac{1}{2}', '\\tfrac 12', '$\\frac{1}{2}$'],
	['a*b', 'a \\cdot b', 'a × b', 'a*b'],
	['x-1', 'x − 1', 'x – 1', 'x - 1'],
	['sqrt2+sqrt2', '\\sqrt{2+\\sqrt{2}}', 'sqrt(2+sqrt(2))', '√(2+√2)'],
	['pi/2', '\\frac{\\pi}{2}', 'π/2'],
	['2nchoosen', '\\binom{2n}{n}', '\\dbinom{2n}n', '{2n \\choose n}'],
	['10000', '10,000', '10{,}000'],
	['3*3', '3 \\times 3', '3x3', '3 x 3', '3 × 3'],
	['2^n-1', '2^n - 1', '2^{n}-1', '2^(n) - 1'],
	['2^‹n-1›', '2^{n-1}', '2^(n-1)', '2^{(n-1)}'],
	['x^‹n-1/2›', 'x^{\\frac{n-1}{2}}', 'x^{(n-1)/2}', 'x^((n-1)/2)'],
	['x^‹2^‹n-1››', 'x^{2^{n-1}}', 'x^(2^(n-1))'],
	['f^-1x', 'f^{-1}(x)', 'f^-1(x)', 'f^(-1)(x)'],
	['1,2,...,n', '1, 2, \\ldots, n', '1,2,\\dots,n', '1, 2, …, n']
];
