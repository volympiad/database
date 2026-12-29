/**
 * What a query says to look for in the texts: words, formulas, and what is in quotes. The library asks for
 * each in its own way (`vodb.found_problems()`). Pure.
 */
export type QueryTerm =
	/** Matches words that begin with one of these. */
	| { kind: 'word'; spellings: string[] }
	/**
	 * `exact` matches whole words only: numbers, for "10" must not find 100, and words so short that they
	 * begin most others. `phrase` matches whole words next to each other. `formula` matches a formula that
	 * holds this one, however it is written, or else its parts as `exact` does.
	 */
	| { kind: 'exact' | 'phrase' | 'formula'; body: string };

/**
 * British and American endings and stems; a query with one is looked for with the other as well. Texts say "divides" for
 * "divisible by" as often; whoever types "n^2+1 divides" means that side of it.
 */
const SPELLINGS: [RegExp, string][] = [
	[/centre/, 'center'],
	[/center/, 'centre'],
	[/colour/, 'color'],
	[/color/, 'colour'],
	[/neighbour/, 'neighbor'],
	[/neighbor/, 'neighbour'],
	[/^((?:centi|deci|kilo|milli)?)metre/, '$1meter'],
	[/^((?:centi|deci|kilo|milli)?)meter/, '$1metre'],
	[/^divisible$/, 'divides']
];

/** Texts leave out the accents of a name as often: "Möbius", "Erdős". What a shorter word begins with, too many do. */
const ACCENTED = /^(?=.*[^a-z])\p{Script=Latin}{5,}$/u;
const withoutAccents = (word: string): string => word.normalize('NFD').replace(/\p{Mn}/gu, '');

/** A word of a query in every usual spelling, as it was typed first. */
export function spellingsOf(word: string): string[] {
	const [other] = SPELLINGS.filter(([from]) => from.test(word));
	const spellings = [
		word,
		...(other ? [word.replace(...other)] : []),
		...(ACCENTED.test(word) ? [withoutAccents(word)] : [])
	];
	return [...new Set(spellings)];
}

/** Letters, or a TeX command, of which only the name was indexed. */
const WORD = /^\\?(\p{L}{3,})$/u;
/** "nine-point" is in the texts as "nine point" as well. */
const COMPOUND = /^\p{L}+(?:-\p{L}+)+$/u;

/** One letter or number, or two letters as in "ab", perhaps with signs and brackets around: a part of an operation with spaces in it. */
const PIECE =
	/^[-+*/·×=<>≤≥≠≡^_!]*[([{]*(?:\p{L}{1,2}|\p{N}+(?:[.,]\p{N}+)*)?[)\]}]*[-+*/·×=<>≤≥≠≡^_]*$/u;
/** What only a formula has: a power, an index, a comparison, a function or command of something, a size, the times sign. */
const FORMULA_SIGN = /[\^_=<>≤≥≠≡·×²³√]|\*(?=.)|\\\p{L}+[^\p{L}]|\p{L}\((?!e?s\))|\p{N}x(?=\p{N})/u;
/** An operation between two numbers or letters. "Non-cyclic" and "and/or" are words, "2015-2020" and "1998/99" years. */
const OPERATION =
	/(?:^|[^\p{L}])(?:\p{L}{1,2}|\p{N}+)[)\]}!']*[-+/][([{\\]*(?:\p{L}{1,2}|\p{N}+)(?!\p{L})/u;
const OF_NUMBERS = /^\p{N}+(?:\.\p{N}+)?-\p{N}+(?:\.\p{N}+)?$|^\p{N}{4}\/\p{N}{2,4}$/u;
const OPEN = /[([{]/g;
const CLOSED = /[)\]}]/g;

/** Whether it is a formula, in however many tokens; the space after a command is not one between tokens. */
function isMathematics(text: string): boolean {
	const formula = text.replace(/(?<!\\\p{L}+)\s+/gu, '');
	return (FORMULA_SIGN.test(formula) || OPERATION.test(formula)) && !OF_NUMBERS.test(formula);
}

/** Whether something is still open, or an operation waits for its other side. */
const goesOn = (formula: string): boolean =>
	/[-+*/·×=<>≤≥≠≡^_(,{]$/.test(formula) ||
	(formula.match(OPEN)?.length ?? 0) > (formula.match(CLOSED)?.length ?? 0);
const isGoneOnWith = (token: string): boolean => /^[-+*/·×=<>≤≥≠≡^_)\]}\\]/.test(token);
/** "\sin x" and "\log_2 x", but not "\pi is". */
const isOfCommand = (formula: string, token: string): boolean =>
	/\\\p{L}+(?:[_^](?:\{[^}]*\}|\S))*$/u.test(formula) && /^(?:\p{L}|\p{N}+)(?!\p{L})/u.test(token);

/**
 * The parts of an unquoted text between spaces, those of a formula together: "a^2 + b^2 divides" are two.
 * "ab" and "2" are of a formula only next to it.
 */
function partsOf(text: string): string[] {
	const parts: { tokens: string[]; isOpen: boolean }[] = [];
	// "8 x 8" is one size
	const joined = text.replace(/(\p{N})\s+x\s+(?=\p{N})/gu, '$1x');
	for (const token of joined.match(/\S+/g) ?? []) {
		const last = parts.at(-1);
		const canBeInside =
			isMathematics(token) || PIECE.test(token) || /^[([{\\]|[)\]}]$|\\\p{L}+$/u.test(token);
		const before = last?.tokens.join(' ') ?? '';
		const isSame = goesOn(before) || isGoneOnWith(token) || isOfCommand(before, token);
		if (last?.isOpen && canBeInside && isSame) {
			last.tokens.push(token);
		} else parts.push({ tokens: [token], isOpen: canBeInside });
	}
	return parts.flatMap(({ tokens }) => {
		const whole = tokens.join(' ');
		return isMathematics(whole) ? [whole] : tokens;
	});
}

/** More words than these say nothing more, and each has to be looked for in every text. */
const MAX_TERMS = 10;

function termOf(part: string): QueryTerm {
	const word = WORD.exec(part);
	if (word) return { kind: 'word', spellings: spellingsOf(word[1]) };
	if (isMathematics(part)) return { kind: 'formula', body: part };
	if (COMPOUND.test(part)) return { kind: 'phrase', body: part.replaceAll('-', ' ') };
	return { kind: 'exact', body: part };
}

/** The terms of a query, each once: of a whole sentence the longest, which tell the most. */
export function queryTerms(query: string): QueryTerm[] {
	const parts = (query.toLowerCase().match(/"[^"]*"?|[^"]+/g) ?? []).flatMap(
		(part): QueryTerm[] => {
			if (!part.startsWith('"')) return partsOf(part).map(termOf);
			const quoted = part.replaceAll('"', '').trim();
			const parts = partsOf(quoted);
			// a formula is kept together as it is
			return parts.length > 1 ? [{ kind: 'phrase', body: quoted }] : parts.map(termOf);
		}
	);
	const keyOf = (term: QueryTerm) => (term.kind === 'word' ? term.spellings[0] : term.body);
	const terms = [...new Map(parts.map((term) => [keyOf(term), term])).values()];
	if (terms.length <= MAX_TERMS) return terms;
	const longest = new Set(
		terms.toSorted((a, b) => keyOf(b).length - keyOf(a).length).slice(0, MAX_TERMS)
	);
	return terms.filter((term) => longest.has(term));
}
