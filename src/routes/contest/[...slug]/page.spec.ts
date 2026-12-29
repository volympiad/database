import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import type { KeyLine } from '#lib/answer.ts';
import type { ContestDetail, ProblemSummary } from '#lib/vodb-model.ts';
import Page from './+page.svelte';

const competition = { slug: 'imo', shortName: 'IMO' };
const paper = { slug: 'imo-2001', name: 'IMO 2001', year: 2001, paper: null };

function entry(label: string | null, slug: string): ContestDetail['entries'][number] {
	const problem: ProblemSummary = {
		id: slug,
		slug,
		appearance: {
			competition,
			organisation: null,
			contest: paper,
			label,
			printedLabel: null,
			ordinal: null,
			slug,
			sourceUrl: null
		},
		title: label ? `IMO 2001 Problem ${label}` : 'IMO 2001',
		answerType: null,
		difficulty: null,
		subjects: [],
		topics: [],
		languages: ['en'],
		displayPolicy: 'full',
		statementLanguage: 'en',
		isDefaultText: true,
		statementHtml: '<p>Text.</p>',
		attribution: null
	};
	return { label, ordinal: null, problem, hasAnswer: false };
}

function pageOf(
	entries: ContestDetail['entries'],
	changes: Partial<ContestDetail> = {},
	form: { key: KeyLine[] } | null = null
): string {
	const contest = {
		...paper,
		competition,
		organisation: null,
		date: null,
		problemCount: entries.length,
		fullCount: null,
		entries,
		isPaper: true,
		previous: null,
		next: null,
		sameYear: [],
		yearBefore: null,
		yearAfter: null,
		time: null,
		days: [],
		...changes
	} as unknown as ContestDetail;
	const data = { contest } as never;
	return render(Page, { props: { data, params: { slug: paper.slug }, form } }).body;
}

it('sets problems without a number apart from the numbered ones', () => {
	const html = pageOf([entry('1', 'imo-2001-1'), entry('3', 'imo-2001-3'), entry(null, 'abc')]);
	const [numbered, unnumbered] = html.split('>Other problems<');
	expect(numbered).toContain('/problem/imo-2001-3');
	expect(numbered).not.toContain('/problem/abc');
	expect(unnumbered).toContain('/problem/abc');
});

it('has links to the numbers of a paper longer than a screen or two', () => {
	const paperOf = (problems: number) =>
		pageOf(Array.from({ length: problems }, (_, i) => entry(`${i + 1}`, `imo-2001-${i + 1}`)));
	const long = paperOf(11);
	expect(long).toContain('href="#imo-2001-11"');
	expect(long).toContain('id="imo-2001-11"');
	expect(paperOf(10)).not.toContain('href="#');
});

// was: the same line under each of twenty-five problems
it('gives the credit that most texts share once, and another with its problem', () => {
	const credited = (label: string, attribution: string) => {
		const one = entry(label, `imo-2001-${label}`);
		return { ...one, problem: { ...one.problem, attribution } };
	};
	const countOf = (text: string, ...entries: ContestDetail['entries']) =>
		// without the line that is only on paper
		pageOf(entries)
			.replace(/<p[^>]*print-credit[^]*?<\/p>/, '')
			.split(text).length - 1;
	expect(countOf('© IMO.', credited('1', '© IMO.'), credited('2', '© IMO.'))).toBe(1);
	const mixed = [credited('1', '© IMO.'), credited('2', '© IMO.'), credited('3', '© B.')];
	expect(countOf('© IMO.', ...mixed)).toBe(1);
	expect(countOf('© B.', ...mixed)).toBe(1);
});

it('ends a printed paper with each credit once', () => {
	const credited = (label: string, attribution: string | null) => {
		const one = entry(label, `imo-2001-${label}`);
		return { ...one, problem: { ...one.problem, attribution } };
	};
	const creditOf = (...entries: ContestDetail['entries']) =>
		/print-credit[^>]*>([^<]*)</.exec(pageOf(entries))?.[1].trim();
	const mixed = [credited('1', '© IMO.'), credited('2', '© B.'), credited('3', '© IMO.')];
	expect(creditOf(...mixed)).toBe('© IMO. © B.');
	expect(creditOf(credited('1', null))).toBe('');
});

it('says how long the contestants have, on each day of an olympiad', () => {
	const day = { minutes: 270, isOfficial: true };
	const days = ['Day 1', 'Day 2'].map((name) => ({ name, time: day }));
	const entries = [entry('1', 'imo-2001-1')];
	expect(pageOf(entries, { days })).toContain('1 problem · 2 days, 4 h 30 min each<');
	expect(pageOf(entries, { time: { minutes: 75, isOfficial: true } })).toContain(
		'1 problem · 75 min<'
	);
	expect(pageOf(entries)).toContain('1 problem<');
});

// was: only of a paper with a known time and an answer to every problem, so of no olympiad
it('offers every paper as a mock on Judge, also one without a time, a number or an answer', () => {
	const link = 'href="https://judge.volympiad.org/mocks/new?paper=paper-id"';
	const id = 'paper-id';
	expect(pageOf([entry('1', 'imo-2001-1')], { id })).toContain(link);
	expect(pageOf([entry(null, 'abc')], { id })).toContain(link);
	// what is of a year and of none of its papers is no paper; where no text can be shown there is nothing to solve
	expect(pageOf([entry(null, 'abc')], { id, isPaper: false })).not.toContain('mocks/new');
	const hidden = entry('1', 'imo-2001-1');
	hidden.problem = { ...hidden.problem, statementHtml: null };
	expect(pageOf([hidden], { id })).not.toContain('mocks/new');
});

// was: "15 problems", and a mock of 40 minutes with them
it('says how many problems the contest had, and offers no mock of a part of it', () => {
	const entries = Array.from({ length: 4 }, (_, i) => entry(`${i + 1}`, `imo-2001-${i + 1}`));
	const whole = pageOf(entries, { fullCount: 4 });
	expect(whole).toContain('>4 problems<');
	expect(whole).toContain('mocks/new');
	const almost = pageOf(entries, { fullCount: 5 });
	expect(almost).toContain('>4 of 5 problems<');
	expect(almost).toContain('mocks/new');
	const part = pageOf(entries, { fullCount: 6 });
	expect(part).toContain('>4 of 6 problems<');
	expect(part).not.toContain('mocks/new');
});

it('leads to the same paper of the years around, by the name of the year', () => {
	const html = pageOf([entry('1', 'imo-2001-1')], {
		yearBefore: {
			slug: 'usamts-2000-1',
			name: 'USAMTS 1999/00 Round 1',
			year: 2000,
			paper: '1999/00 Round 1'
		},
		yearAfter: null
	});
	expect(html).toMatch(/href="\/contest\/usamts-2000-1"[^>]*aria-label="USAMTS 1999\/00 Round 1"/);
	expect(html).toMatch(/Other years:[^]*1999\/00\s*</);
	expect(pageOf([entry('1', 'imo-2001-1')])).not.toContain('Other years:');
});

const aime = (year: number, name: string) => ({
	slug: `aime-${year}-${name.toLowerCase()}`,
	name: `AIME ${year} ${name}`,
	year,
	paper: name
});

// was: the arrows above went from year to year, and those below from paper to paper
it('has the paper before and after at both ends, by their short names', () => {
	const html = pageOf([entry('1', 'imo-2001-1')], {
		previous: aime(2000, 'II'),
		next: aime(2001, 'II'),
		sameYear: [aime(2001, 'II')],
		yearBefore: aime(2000, 'I'),
		yearAfter: aime(2002, 'I')
	});
	const steps = [...html.matchAll(/<nav aria-label="(Other years[^"]*)"([^]*?)<\/nav>/g)];
	expect(steps).toHaveLength(2);
	for (const [, , nav] of steps) {
		expect(nav).toMatch(/href="\/contest\/aime-2000-ii"[^]*2000 II[^]*2001 II/);
	}
	const text = html.replace(/<!--.*?-->|<[^>]+>/g, '').replace(/\s+/g, ' ');
	expect(text).toContain('Other years: 2000, 2002');
	// the button beside the title leads there
	expect(text).not.toContain('2001: II');
});

// was: buttons eight lines high on a phone
it('says no more than "Next" where the name of a paper is long', () => {
	const next = aime(2002, 'National competition Secondary schools Variant B');
	const html = pageOf([entry('1', 'imo-2001-1')], { next });
	const [, label, text] = /rel="next"[^>]*aria-label="([^"]*)"[^>]*>([^]*?)<\/a>/.exec(html)!;
	expect(label).toBe(`Next: ${next.name}`);
	expect(text.replace(/<[^>]+>/g, '').trim()).toBe('Next');
});

it('leads to the page of the contest where a year has many papers', () => {
	const sameYear = Array.from({ length: 9 }, (_, index) => aime(2001, `R${index}`));
	const html = pageOf([entry('1', 'imo-2001-1')], { sameYear });
	expect(html).toMatch(/href="\/competition\/imo#year-2001"[^>]*>\s*All of 2001/);
	expect(html).not.toContain('2001:');
});

const inLanguages = (label: string, languages: string[], statementLanguage = 'en') => {
	const one = entry(label, `imo-2001-${label}`);
	const isDefaultText = statementLanguage === 'en';
	return { ...one, problem: { ...one.problem, languages, statementLanguage, isDefaultText } };
};

it('offers the other language that most of the paper is in', () => {
	const both = [inLanguages('1', ['en', 'bg']), inLanguages('2', ['en', 'bg', 'de'])];
	const html = pageOf([...both, inLanguages('3', ['en'])]);
	expect(html).toMatch(/href="\/contest\/imo-2001\?lang=bg"[^>]*>Bulgarian/);
	expect(html).not.toContain('German');
	expect(pageOf([inLanguages('1', ['en'])])).not.toContain('Read in');
});

// was: the next paper, and each problem's own neighbors, were in English again
it('keeps the language it is read in on the way to other papers', () => {
	const html = pageOf([inLanguages('1', ['en', 'bg'], 'bg')], { next: aime(2002, 'I') });
	expect(html).toContain('href="/contest/aime-2002-i?lang=bg"');
	expect(html).toContain('href="/problem/imo-2001-1?lang=bg"');
	// back to the language of the site needs no word in the address
	expect(html).toMatch(/href="\/contest\/imo-2001"[^>]*>English/);
});

const markedOnly = (id: string, printedLabel: string | null): ContestDetail['entries'][number] => {
	const one = entry(null, id);
	return {
		...one,
		problem: { ...one.problem, appearance: { ...one.problem.appearance, printedLabel } }
	};
};

it('numbers problems by their source where a number is that of one alone', () => {
	const html = pageOf([
		entry('3', 'imo-2001-3'),
		markedOnly('a', 'p1'),
		markedOnly('b', '1.'),
		markedOnly('c', 'p2'),
		markedOnly('d', 'p3')
	]);
	expect(html).toContain('Problem\u00a02');
	expect(html).not.toContain('Problem\u00a01');
	// ours is 3 already
	expect(html.match(/>\s*Problem\s*<\/a>/g)).toHaveLength(3);
});

// was: Problem 5 after Problem 6, under "Other problems"
it('puts a problem whose number only its source gives at its place', () => {
	const html = pageOf([
		entry('4', 'imo-2001-4'),
		entry('6', 'imo-2001-6'),
		markedOnly('five', '5'),
		markedOnly('none', null)
	]);
	const [numbered, unnumbered] = html.split('>Other problems<');
	const places = ['/problem/imo-2001-4', '/problem/five', '/problem/imo-2001-6'].map((href) =>
		numbered.indexOf(href)
	);
	expect(places).not.toContain(-1);
	expect(places).toEqual(places.toSorted((a, b) => a - b));
	expect(numbered).toContain('Problem\u00a05');
	expect(unnumbered).toContain('/problem/none');
});

it('counts problems without a number on paper, and says so', () => {
	const said = 'Numbers added for printing.';
	expect(pageOf([markedOnly('a', null), markedOnly('b', null)])).toContain(said);
	expect(pageOf([markedOnly('a', null), entry('1', 'imo-2001-1')])).not.toContain(said);
	expect(pageOf([markedOnly('a', 'p1'), markedOnly('b', 'p2')])).not.toContain(said);
});

// was: "2025 AIME", with one problem, as if it were a paper beside AIME I and II
it('does not call the other problems of a year a paper', () => {
	const html = pageOf([entry(null, 'abc')], { isPaper: false });
	expect(html).toMatch(/<h1[^>]*>\s*Other problems of IMO 2001\s*<\/h1>/);
});

it('has no buttons to other papers where there are none', () => {
	expect(pageOf([entry('1', 'imo-2001-1')])).not.toContain('Other years');
});

it('has no such part where every problem has its number', () => {
	expect(pageOf([entry('1', 'imo-2001-1')])).not.toContain('>Other problems<');
});

const withDifficulty = (label: string, value: number): ContestDetail['entries'][number] => {
	const rated = entry(label, `imo-2001-${label}`);
	return { ...rated, problem: { ...rated.problem, difficulty: value } };
};

it('shows how hard the problems are when that tells them apart', () => {
	const index = /data-testid="paper-index"[\s\S]*Estimated difficulty/;
	const html = pageOf([withDifficulty('1', 5), withDifficulty('2', 7)]);
	expect(html).toMatch(index);
	expect(html).toContain('width: 50%');
	expect(html).toContain('href="#imo-2001-2"');
	expect(pageOf([withDifficulty('1', 7), withDifficulty('2', 7)])).not.toMatch(index);
	expect(pageOf([entry('1', 'imo-2001-1'), withDifficulty('2', 7)])).not.toMatch(index);
});

const typed = (label: string, answerType: ProblemSummary['answerType']) => {
	const one = entry(label, `imo-2001-${label}`);
	return { ...one, problem: { ...one.problem, answerType } };
};

// was: "Integer" under each of the fifteen problems of an AIME
it('names the type of an answer only where the problems differ in it', () => {
	const same = pageOf([typed('1', 'number:integer'), typed('2', 'number:integer')]);
	expect(same).not.toContain('Integer');
	expect(pageOf([typed('1', 'number:integer'), typed('2', 'proof')])).toContain('Integer');
});

// was: also where no problem has one, and then "No answers yet"
it('offers the answers where there are some, and has none of them before', () => {
	const unknown = typed('1', 'number:integer');
	expect(pageOf([unknown])).not.toContain('Show answers');
	expect(pageOf([unknown, { ...typed('2', 'number:integer'), hasAnswer: true }])).toContain(
		'Show answers'
	);
});

it('has the answers it was asked for at the top, and for a printer at the end', () => {
	const key = [{ name: '7', html: '42' }];
	const body = pageOf([typed('7', 'number:integer')], {}, { key });
	const [first, second] = [body.indexOf('"answer-key"'), body.indexOf('"printed-key"')];
	const problems = body.indexOf('data-testid="paper"');
	expect(first).toBeGreaterThan(-1);
	expect(first).toBeLessThan(problems);
	expect(second).toBeGreaterThan(problems);
	expect(body).not.toContain('Show answers');
});
