import { beforeEach, expect, it, vi } from 'vitest';
import { listFacets, revealAnswer, searchProblems, understand } from '#lib/server/vodb.ts';
import type { ProblemSummary } from '#lib/vodb-model.ts';
import { actions, load } from './+page.server.ts';
import type { PageServerData } from './$types';

vi.mock('#lib/server/vodb.ts', () => ({
	listFacets: vi.fn(),
	revealAnswer: vi.fn(),
	searchProblems: vi.fn(),
	understand: vi.fn()
}));

/** A list of this many problems, in pages of as many as are asked for; every tenth has no text to show. */
function holdProblems(total: number) {
	vi.mocked(searchProblems).mockImplementation(async (_, { cursor, limit } = {}) => {
		const start = Number(cursor ?? 0);
		const end = Math.min(start + limit!, total);
		const problemAt = (index: number) =>
			({
				id: `p${index + 1}`,
				answerType: 'number:integer',
				statementHtml: (index + 1) % 10 === 0 ? null : '<p>Text.</p>'
			}) as ProblemSummary;
		return {
			items: Array.from({ length: end - start }, (_, index) => problemAt(start + index)),
			total,
			start,
			cursor: cursor ?? null,
			nextCursor: end < total ? String(end) : null,
			prevCursor: null
		} as never;
	});
}

beforeEach(() => {
	vi.mocked(understand).mockImplementation(async (filters) => filters);
	vi.mocked(listFacets).mockResolvedValue({
		competitions: [{ slug: 'imo', shortName: 'IMO', name: 'IMO', organisation: null }],
		topics: []
	} as never);
});

const sheet = async (address: string, method = 'GET') => {
	const url = new URL(address, 'http://localhost');
	return (await load({ url, request: new Request(url, { method }) } as never)) as PageServerData;
};

// was: "Print these", the twenty of the page one was on, under the title "Problems"
it('has the first hundred problems of a search, and its name', async () => {
	holdProblems(130);
	const { name, problems, total, sizes, listHref, address } = await sheet(
		'/print?competition=imo&from=1990'
	);
	expect(name).toBe('IMO, from 1990');
	expect(problems).toHaveLength(90);
	expect(problems.at(-1)!.id).toBe('p99');
	expect(total).toBe(130);
	expect(listHref).toBe('/search?competition=imo&from=1990');
	expect(address).toBe('/print?competition=imo&from=1990');
	expect(sizes).toEqual([
		{ name: 'First 20', href: '/print?competition=imo&from=1990&first=20', isCurrent: false },
		{ name: 'First 50', href: '/print?competition=imo&from=1990&first=50', isCurrent: false },
		{ name: 'First 100', href: '/print?competition=imo&from=1990', isCurrent: true }
	]);
});

it('has fewer when that is asked for, and offers no size that a shorter one has filled', async () => {
	holdProblems(45);
	const current = (sizes: Awaited<ReturnType<typeof sheet>>['sizes']) =>
		sizes.map(({ name, isCurrent }) => (isCurrent ? `[${name}]` : name));
	const { problems, sizes } = await sheet('/print?first=20');
	expect(problems).toHaveLength(18);
	expect(current(sizes)).toEqual(['[First 20]', 'All 45']);
	expect(current((await sheet('/print')).sizes)).toEqual(['First 20', '[All 45]']);
	holdProblems(20);
	expect((await sheet('/print')).sizes).toEqual([]);
});

it('has one address for each sheet', async () => {
	holdProblems(1);
	const redirect = expect.objectContaining({ status: 307, location: '/print?competition=imo' });
	await expect(sheet('/print?competition=imo&q=&cursor=abc')).rejects.toEqual(redirect);
	await expect(sheet('/print?competition=imo&first=7')).rejects.toEqual(redirect);
	// without script the page comes again with the answers, under their address
	expect((await sheet('/print?/answers&competition=imo', 'POST')).address).toBe(
		'/print?competition=imo'
	);
});

it('sends the answers when they are asked for, by the places on the sheet', async () => {
	holdProblems(12);
	expect(JSON.stringify(await sheet('/print'))).not.toContain('42');
	vi.mocked(revealAnswer).mockImplementation(
		async (id) => (id === 'p11' ? { type: 'number:integer', accepted: ['42'] } : null) as never
	);
	const { key } = (await actions.answers({
		url: new URL('http://localhost/print?/answers')
	} as never)) as { key: unknown };
	// the tenth has no text and is not on it
	expect(key).toEqual([{ name: '10', html: '42' }]);
});
