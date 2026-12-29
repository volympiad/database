import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { ANSWER_TYPES, answerLine, type StoredAnswerType } from '#lib/catalogue/answer-types.ts';
import type { ProblemDetail } from '#lib/vodb-model.ts';
import Page from './+page.svelte';

const problem: ProblemDetail = {
	id: 'id',
	slug: 'apmo-2000-1',
	appearance: {
		competition: { slug: 'apmo', shortName: 'APMO' },
		organisation: null,
		contest: { slug: 'apmo-2000', name: 'APMO 2000', year: 2000, paper: null },
		label: '1',
		printedLabel: null,
		ordinal: 1,
		slug: 'apmo-2000-1',
		sourceUrl: null
	},
	title: 'APMO 2000 Problem 1',
	answerType: 'proof',
	difficulty: null,
	subjects: [],
	topics: [],
	languages: ['en'],
	originalLanguage: 'en',
	displayPolicy: 'full',
	statementLanguage: 'en',
	isDefaultText: true,
	statementHtml: '<p>Text.</p>',
	attribution: 'Problem © APMO.',
	appearances: [],
	provenance: {
		sourceName: 'Open Archive',
		sourceHome: null,
		sourceUrl: null,
		retrievedAt: null,
		rightsHolder: 'APMO',
		credit: 'Problem © APMO.',
		licences: [],
		displayPolicy: 'full'
	},
	hasAnswer: false,
	solutionLink: null,
	previous: null,
	next: null
};

const htmlOf = (changes: Partial<ProblemDetail>): string =>
	render(Page, { props: { data: { problem: { ...problem, ...changes } }, form: null } as never })
		.body;
const textOf = (html: string): string =>
	html.replace(/<!--.*?-->|<[^>]+>/g, '').replace(/\s+/g, ' ');
const pageOf = (changes: Partial<ProblemDetail>): string => textOf(htmlOf(changes));

/** The credit line as it reads. */
function creditLine(changes: Partial<ProblemDetail['provenance']> = {}): string {
	const data = { problem: { ...problem, provenance: { ...problem.provenance, ...changes } } };
	const { body } = render(Page, { props: { data, form: null } as never });
	return body
		.slice(body.indexOf('data-testid="attribution"'))
		.replace(/<!--.*?-->/g, '')
		.replace(/^[^>]*>|<[^>]+>/g, '')
		.replace(/\s+/g, ' ');
}

it('leads to the text at its source where that has an address', () => {
	expect(creditLine()).toMatch(/^Problem © APMO\. Rights and corrections/);
	expect(creditLine({ sourceUrl: 'https://source.example/1' })).toContain(
		'Problem © APMO. See the source.'
	);
});

// was: "License: none stated" beside the licence of the data set
it('gives each licence with its owner', () => {
	expect(creditLine()).not.toContain('License');
	const line = creditLine({
		licences: [
			{ layer: 'intermediary', name: 'CC-BY-4.0', url: 'https://licence.example/by' },
			{ layer: 'copy', name: 'MIT', url: null }
		]
	});
	expect(line).toContain('License: CC BY 4.0 (the transcription), MIT License (the data set).');
});

it('leads to Judge where there is a text to solve, and takes reports of mistakes', () => {
	const { body } = render(Page, { props: { data: { problem }, form: null } as never });
	expect(body).toContain('href="https://judge.volympiad.org/problems/apmo-2000-1"');
	const withheld = { ...problem, statementHtml: null };
	const without = render(Page, { props: { data: { problem: withheld }, form: null } as never });
	expect(without.body).not.toContain('judge.volympiad.org/problems');
	expect(without.body).not.toContain('Copy LaTeX');
	expect(without.body).toMatch(/href="[^"]*issues[^"]*"[^>]*>(<!--.*?-->|\s)*Report a mistake/);
});

it('has the problems before and after it above the title', () => {
	const between = {
		previous: { slug: 'apmo-1999-5', label: '5' },
		next: { slug: 'abc', label: null }
	};
	expect(pageOf(between)).toMatch(/Problem 5\s+p\s+Next\s+n\s+APMO 2000 Problem 1/);
	expect(pageOf({})).not.toMatch(/Previous|Next/);
});

it('says how hard the problem is by our estimate, and leads to how that is made', () => {
	const [, shown] = htmlOf({ difficulty: 7, answerType: null }).match(
		/data-testid="facts">([^]*?)<\/details>/
	)!;
	expect(textOf(shown)).toMatch(
		/^ ?Estimated difficulty 7\.0 .*From 1 .* to 10 .*problem number\./
	);
	// without script as well
	expect(shown).toMatch(/<a href="\/about#difficulty"[^>]*>How it’s estimated<\/a>/);
	expect(pageOf({ difficulty: null })).not.toMatch(/difficulty/i);
});

it('tells which other language is the original', () => {
	const page = pageOf({ languages: ['en', 'de', 'ru'], originalLanguage: 'de' });
	expect(page).toContain('Read in German (the original), Russian');
	expect(pageOf({ languages: ['en', 'de'] })).not.toContain('original');
});

// was: the subject above the text, and the topics below the answer nobody had asked for yet
it('has the topics folded away', () => {
	const about = {
		subjects: [{ slug: 'geometry', name: 'Geometry' }],
		topics: [
			{ slug: 'geometry', name: 'Geometry', parent: null },
			{ slug: 'geometry/circles', name: 'Circles', parent: 'geometry' }
		]
	};
	const { body } = render(Page, {
		props: { data: { problem: { ...problem, ...about } }, form: null } as never
	});
	const [folded] = body.match(/<details[^>]*data-testid="topics">[^]*?<\/details>/)!;
	expect(folded).not.toMatch(/^<details[^>]* open/);
	expect(folded).toMatch(/<summary[^>]*>[^]*Show topics[^]*<\/summary>/);
	expect(folded.match(/Geometry|Circles/g)).toEqual(['Geometry', 'Circles']);
	expect(body.replace(folded, '')).not.toMatch(/Geometry|Circles|data-subject/);
	expect(pageOf({})).not.toContain('Show topics');
});

// was: "IMO Shortlist 2019 · Problem C5" in sight on the page of an unsolved problem of combinatorics
describe('a number elsewhere that tells the subject', () => {
	const place = (
		name: string,
		slug: string,
		label: string | null,
		printedLabel: string | null
	) => ({
		...problem.appearance,
		contest: { slug: `paper-of-${slug}`, name, year: 2019, paper: null },
		label,
		printedLabel,
		slug
	});
	const usual = place('IMO 2019', 'imo-2019-3', '3', null);
	const telling = place('IMO Shortlist 2019', 'isl-2019-c5', 'C5', null);
	const marked = place('ELMO Shortlist 2019', 'abc', null, 'C4');
	const shown = { appearance: usual, appearances: [usual, telling, marked] };

	/** The page before and after its topics are asked for. */
	function partsOf(changes: Partial<ProblemDetail>) {
		const data = { problem: { ...problem, ...changes } };
		const { body } = render(Page, { props: { data, form: null } as never });
		const folded = body.match(/<details[^>]*data-testid="topics">[^]*?<\/details>/)?.[0] ?? '';
		return { folded, inSight: body.replace(folded, '') };
	}

	it('is folded away with the topics, and so is the link that shows it', () => {
		const { folded, inSight } = partsOf(shown);
		expect(inSight).toContain('href="/contest/paper-of-isl-2019-c5"');
		expect(inSight.replaceAll('paper-of-isl-2019-c5', '')).not.toMatch(/C5|c5|C4/);
		expect(folded).toMatch(/IMO Shortlist 2019[^]*href="\/problem\/isl-2019-c5"[^]*C5/);
		expect(folded).toMatch(/ELMO Shortlist 2019[^]*“C4”/);
	});

	it('is told where the title has it', () => {
		const { folded, inSight } = partsOf({ ...shown, appearance: telling });
		expect(folded).toBe('');
		expect(inSight).toContain('Problem\u00a0C5');
	});
});

it('lists the other papers it was set in with its number there', () => {
	const place = (slug: string, name: string, label: string | null) => ({
		...problem.appearance,
		contest: { slug: slug.replace(/-\d$/, ''), name, year: 2000, paper: null },
		label,
		slug
	});
	const here = problem.appearance;
	const page = htmlOf({
		appearances: [here, place('amc10-2', 'AMC 10', '2'), place('abc', 'Sample', null)]
	});
	const [listed] = page.match(/<section[^>]*data-testid="appearances">[^]*?<\/section>/)!;
	expect(textOf(listed)).toMatch(/^\s*Also in\s+AMC 10 · Problem 2\s*Sample\s*$/);
	expect(listed).toContain('href="/problem/amc10-2"');
	expect(listed).toContain('href="/contest/abc"');
	expect(htmlOf({ appearances: [here] })).not.toContain('data-testid="appearances"');
});

// was: a solution without its formulas, or no word that there is one elsewhere
it('leads to a solution where one can be read', () => {
	const url = 'https://contest.example/solutions.pdf';
	const linked = htmlOf({ solutionLink: { url, label: 'Official solution' } });
	expect(linked).toMatch(new RegExp(`<a[^>]*href="${url}"[^>]*>[^]*?Official solution`));
	expect(pageOf({})).not.toContain('solution');
});

describe('the answer', () => {
	const LINES = Object.entries(ANSWER_TYPES)
		.filter(([type]) => type !== 'proof')
		.map(([type, info]) => [type as StoredAnswerType, answerLine(info)] as const);

	it.each(LINES)('of the type %s is headed by "%s"', (answerType, line) => {
		expect(pageOf({ answerType, hasAnswer: true })).toContain(`Answer ${line}`);
	});

	// was: "Answer", "Short answer", and nothing below, as if a button had failed to load
	it('can be shown where there is one, and else the page says that there is none yet', () => {
		const [button, line] = ['Show answer', 'No answer yet'];
		for (const answerType of ['number:integer', null] as const) {
			const known = pageOf({ answerType, hasAnswer: true });
			expect(known).toContain(button);
			expect(known).not.toContain(line);
			const unknown = pageOf({ answerType });
			expect(unknown).toContain(line);
			expect(unknown).not.toContain(button);
		}
	});

	// was: a heading "Answer" with the word "Proof" below it, and nothing more
	it('has no part of its own where a proof is asked for: that is said below the title', () => {
		const proof = htmlOf({ answerType: 'proof', difficulty: 7 });
		expect(proof).not.toContain('data-testid="answer"');
		expect(textOf(proof)).toMatch(/Proof\s+·\s+Estimated difficulty 7\.0/);
		expect(pageOf({ answerType: 'number:integer', difficulty: 7 })).not.toContain('Proof');
	});

	it('of an unknown type has no name', () => {
		const names = new RegExp(`Answer (${LINES.map(([, line]) => line).join('|')})`);
		expect(pageOf({ answerType: null, hasAnswer: true })).toContain('Answer Show answer');
		expect(pageOf({ answerType: null })).not.toMatch(names);
	});
});
