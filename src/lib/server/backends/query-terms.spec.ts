import { describe, expect, it } from 'vitest';
import { queryTerms, spellingsOf } from './query-terms.ts';

/** The terms, readable: `word`, `=exact`, `"phrase"`, `[formula]`. */
const terms = (query: string) =>
	queryTerms(query).map((term) => {
		if (term.kind === 'word') return term.spellings[0];
		return { exact: `=${term.body}`, phrase: `"${term.body}"`, formula: `[${term.body}]` }[
			term.kind
		];
	});

describe('queryTerms', () => {
	it('takes words as beginnings, and everything that is not a word exactly', () => {
		expect(terms('Triangle 10 x \\sqrt déjà')).toEqual(['triangle', '=10', '=x', 'sqrt', 'déjà']);
	});

	// was: "ab" was looked for in every word that begins so, and "p" of "imo p6" in half of all texts
	it('takes a word of two letters whole', () => {
		expect(terms('ab \\pi abc')).toEqual(['=ab', '=\\pi', 'abc']);
	});

	it('keeps a quoted phrase together; a quoted word is a word', () => {
		expect(terms('"two numbers" "sum"')).toEqual(['"two numbers"', 'sum']);
		expect(terms('area "two numbers')).toEqual(['area', '"two numbers"']);
	});

	it('finds no term in an empty query or in quotes around nothing', () => {
		for (const query of ['', '   ', '" "', '""']) expect(terms(query), query).toEqual([]);
	});

	// was: "nine-point circle" did not find "nine point circle"
	it('takes the parts of a compound next to each other', () => {
		expect(terms('nine-point circle')).toEqual(['"nine point"', 'circle']);
	});

	it('gives a word nothing that has a meaning in a tsquery', () => {
		const words = queryTerms("a:* o'neil b&c !not (x) \\' <-> déjà").filter(
			(term) => term.kind === 'word'
		);
		expect(words).toEqual([{ kind: 'word', spellings: ['déjà'] }]);
	});

	// was: a query of one word sixty times was looked for sixty times, in every text
	it('takes a word once, however often it is said', () => {
		expect(terms('circle '.repeat(60))).toEqual(['circle']);
	});

	it('takes the ten longest words of a sentence, in its order', () => {
		const sentence = 'let abc be a triangle with circumcenter o and orthocenter h lying inside it';
		expect(terms(sentence)).toEqual(
			'let abc =be triangle with circumcenter and orthocenter lying inside'.split(' ')
		);
	});
});

describe('a formula in a query', () => {
	it.each([
		['a^2+b^2', ['[a^2+b^2]']],
		['a^2 + b^2 = c^2', ['[a^2 + b^2 = c^2]']],
		['(a^2+b^2)/(ab+1)', ['[(a^2+b^2)/(ab+1)]']],
		['\\frac{a^2+b^2}{ab+1}', ['[\\frac{a^2+b^2}{ab+1}]']],
		['\\frac{a}{b} + \\frac{c}{d}', ['[\\frac{a}{b} + \\frac{c}{d}]']],
		['ab + 1 divides a^2 + b^2', ['[ab + 1]', 'divides', '[a^2 + b^2]']],
		['5555^2222 + 2222^5555 divisible by 7', ['[5555^2222 + 2222^5555]', 'divisible', '=by', '=7']],
		['find all functions f(x^2 + f(y))', ['find', 'all', 'functions', '[f(x^2 + f(y))]']],
		['x^2 + y^2 = z^2 1995', ['[x^2 + y^2 = z^2]', '=1995']],
		['ab +1', ['[ab +1]']],
		['ab+ 1 (a -b)', ['[ab+ 1]', '[(a -b)]']],
		['"ab + 1" prime', ['[ab + 1]', 'prime']],
		['1/2', ['[1/2]']],
		['2^n - 1 prime', ['[2^n - 1]', 'prime']],
		['x-1', ['[x-1]']],
		['n ≥ 3', ['[n ≥ 3]']],
		// was: words and letters, each looked for by itself
		['sqrt(2+sqrt(2))', ['[sqrt(2+sqrt(2))]']],
		['f(f(x)) = x', ['[f(f(x)) = x]']],
		['\\sin x + \\cos x', ['[\\sin x + \\cos x]']],
		['\\log_2 x is', ['[\\log_2 x]', '=is']],
		['\\lfloor x \\rfloor is', ['[\\lfloor x \\rfloor]', '=is']],
		['a \\mid b prime', ['[a \\mid b]', 'prime']],
		['3x3 magic square', ['[3x3]', 'magic', 'square']],
		['rook 8 x 8 board', ['rook', '[8x8]', 'board']]
	])('%s is one term', (query, expected) => {
		expect(terms(query)).toEqual(expected);
	});

	it.each([
		['non-cyclic', ['"non cyclic"']],
		['p-adic', ['"p adic"']],
		['and/or', ['=and/or']],
		['2015-2020', ['=2015-2020']],
		['1998/99', ['=1998/99']],
		['problem 5 (2003)', ['problem', '=5', '=(2003)']],
		['triangle abc', ['triangle', 'abc']],
		['2015+', ['=2015+']],
		['circle - tangent', ['circle', '=-', 'tangent']],
		['point(s)', ['=point(s)']],
		['\\pi is irrational', ['=\\pi', '=is', 'irrational']],
		['\\triangle abc', ['triangle', 'abc']]
	])('%s has none', (query, expected) => {
		expect(terms(query)).toEqual(expected);
	});
});

// was: "Erdős" found none of the texts that say "Erdos"
it('looks for a name without its accents, too', () => {
	expect(spellingsOf('möbius')).toEqual(['möbius', 'mobius']);
	expect(spellingsOf('erdős')).toEqual(['erdős', 'erdos']);
	expect(spellingsOf('mobius')).toEqual(['mobius']);
	// too short, or no Latin letters
	for (const word of ['für', 'йогурт']) {
		expect(spellingsOf(word), word).toEqual([word]);
	}
});

it('looks for "divides" where "divisible" is typed', () => {
	expect(spellingsOf('divisible')).toEqual(['divisible', 'divides']);
	expect(spellingsOf('divides')).toEqual(['divides']);
});

it('knows the American and the British spelling of a word', () => {
	const pairs = [
		['circumcenter', 'circumcentre'],
		['center', 'centre'],
		['colored', 'coloured'],
		['neighboring', 'neighbouring'],
		['centimeter', 'centimetre']
	];
	for (const [american, british] of pairs) {
		expect(spellingsOf(american)).toEqual([american, british]);
		expect(spellingsOf(british)).toEqual([british, american]);
	}
	for (const word of ['perimeter', 'diameter', 'triangle', 'parameter']) {
		expect(spellingsOf(word)).toEqual([word]);
	}
});
