import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import { ANSWER_TYPES } from '../catalogue/answer-types.ts';
import type { ProblemSummary } from '../vodb-model.ts';
import ProblemCard from './ProblemCard.svelte';

const problem: ProblemSummary = {
	id: 'id',
	slug: '7zag58sf82ns',
	appearance: {
		competition: { slug: 'pen', shortName: 'PEN' },
		organisation: null,
		contest: null,
		label: null,
		printedLabel: 'PEN P Problems',
		ordinal: null,
		slug: '7zag58sf82ns',
		sourceUrl: null
	},
	title: 'PEN',
	answerType: null,
	difficulty: null,
	subjects: [{ slug: 'algebra', name: 'Algebra' }],
	topics: ['Algebra', 'Sequences', 'Sums', 'Series', 'Limits'].map((name) => ({
		slug: name.toLowerCase(),
		name,
		parent: null
	})),
	languages: ['en', 'ru'],
	displayPolicy: 'full',
	statementLanguage: 'ru',
	isDefaultText: true,
	statementHtml: '<p>Text.</p>',
	attribution: 'Problem © Its Holder.'
};

const inPen1 = {
	...problem.appearance,
	contest: { slug: 'pen-1', name: 'PEN 1', year: null, paper: null }
};

const textOf = (html: string) =>
	html
		.replace(/<!--.*?-->|<[^>]+>/g, '')
		.replace(/\s+/g, ' ')
		.trim();

// was: the name of the paper alone over every problem of the paper of that name
it('calls a problem without a number in its paper a problem, on the screen alone', () => {
	const { body } = render(ProblemCard, {
		props: {
			problem: { ...problem, appearance: inPen1, title: 'PEN 1' },
			inPaper: true
		}
	});
	const [, heading] = /<h3 class="title-item print:hidden">([^]*?)<\/h3>/.exec(body)!;
	expect(heading).toContain('href="/problem/7zag58sf82ns"');
	expect(textOf(heading)).toBe('PEN 1 Problem');
});

it('names in its paper only the problem, and the paper for who hears the page', () => {
	const { body } = render(ProblemCard, {
		props: { problem: { ...problem, appearance: inPen1, title: 'PEN 1 Problem 7' }, inPaper: true }
	});
	expect(body).toContain('<span class="sr-only">PEN 1</span>');
	expect(textOf(body)).toContain('PEN 1 Problem 7');
});

// was: "?" for a difficulty, and "Other" for an answer nobody had classified
it('says how a problem is answered and how hard it is, and nothing of what is not known', () => {
	const known: ProblemSummary = {
		...problem,
		answerType: 'number:rational',
		difficulty: 6
	};
	for (const inPaper of [false, true]) {
		const { body } = render(ProblemCard, { props: { problem: known, inPaper } });
		expect(textOf(body)).toContain(
			`${ANSWER_TYPES['number:rational'].name} · Difficulty 6.0 Text.`
		);
	}
	const bare = render(ProblemCard, { props: { problem } });
	expect(textOf(bare.body)).toBe('PEN Text. Problem © Its Holder.');
	const typeless = render(ProblemCard, { props: { problem: known, hasType: false } });
	expect(textOf(typeless.body)).toContain('PEN Difficulty 6.0 Text.');
});

// was: its subject and before that three topics, which give away how a problem is solved
it('tells nothing of its topics', () => {
	for (const inPaper of [false, true]) {
		const { body } = render(ProblemCard, { props: { problem, inPaper } });
		expect(body).not.toMatch(/Algebra|Sequences|data-subject/);
	}
});

// was: "Number 1 in the source" under eight problems of one paper
it('has the number of the source for a name where the paper says it may', () => {
	const marked = {
		...problem,
		appearance: { ...inPen1, printedLabel: 'p6' },
		title: 'PEN 1'
	};
	const cardOf = (number?: string) =>
		textOf(render(ProblemCard, { props: { problem: marked, inPaper: true, number } }).body);
	expect(cardOf()).toMatch(/^PEN 1 Problem Text\./);
	expect(cardOf('6')).toMatch(/^PEN 1 Problem 6 Text\./);
});

// was: a list printed whole statements and credited nobody
it('credits the statement it shows, and nothing else', () => {
	const cardOf = (changes: Partial<ProblemSummary>) =>
		render(ProblemCard, { props: { problem: { ...problem, ...changes } } }).body;
	expect(cardOf({})).toContain('Problem © Its Holder.');
	expect(cardOf({ displayPolicy: 'link_only', statementHtml: null })).not.toContain('©');
	expect(cardOf({ attribution: null })).not.toContain('data-testid="credit"');
	// what the page has said for all of them
	const creditedOnce = (sharedCredit: string) =>
		render(ProblemCard, { props: { problem, inPaper: true, sharedCredit } }).body;
	expect(creditedOnce('Problem © Its Holder.')).not.toContain('©');
	expect(creditedOnce('Problem © Another.')).toContain('Problem © Its Holder.');
});

it('says which language a statement is in, and which way it runs', () => {
	const cardOf = (statementLanguage: string) =>
		render(ProblemCard, { props: { problem: { ...problem, statementLanguage } } }).body;
	expect(cardOf('ru')).toContain('lang="ru" dir="ltr"');
	expect(cardOf('fa')).toContain('lang="fa" dir="rtl"');
});

it('leads to the problem in the language it shows', () => {
	const { body } = render(ProblemCard, {
		props: { problem: { ...problem, isDefaultText: false } }
	});
	expect(body).toContain('href="/problem/7zag58sf82ns?lang=ru"');
});
