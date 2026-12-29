import { beforeEach, expect, it, vi } from 'vitest';
import { withOptions } from '#lib/server/statement.ts';
import { getProblem, revealAnswer } from '#lib/server/vodb.ts';
import { actions, load } from './+page.server.ts';

vi.mock('#lib/server/vodb.ts', () => ({ getProblem: vi.fn(), revealAnswer: vi.fn() }));

const loadAt = (address: string) => {
	const url = new URL(address, 'http://localhost');
	const slug = url.pathname.replace('/problem/', '');
	return load({ params: { slug }, url } as Parameters<typeof load>[0]);
};

const revealAt = (address: string) => {
	const url = new URL(address, 'http://localhost');
	const slug = url.pathname.replace('/problem/', '');
	return actions.reveal({ params: { slug }, url } as never);
};

const found = (statementHtml: string | null = '<p>Text.</p>') =>
	({
		appearance: { slug: 'imo-1988-6', competition: { shortName: 'IMO' } },
		title: 'IMO 1988 Problem 6',
		statementHtml
	}) as never;

beforeEach(() => {
	vi.mocked(getProblem).mockResolvedValue(found());
});

it('asks for the statement in the language of the address', async () => {
	await loadAt('/problem/imo-1988-6?lang=RU');
	expect(getProblem).toHaveBeenLastCalledWith('imo-1988-6', { language: 'ru' });
	await loadAt('/problem/imo-1988-6');
	expect(getProblem).toHaveBeenLastCalledWith('imo-1988-6', { language: undefined });
});

it('gives a link to the page the text of the problem', async () => {
	const previewOf = async () => (await loadAt('/problem/imo-1988-6'))!.preview;
	expect(await previewOf()).toEqual({ title: 'IMO 1988 Problem 6', description: 'Text.' });
	vi.mocked(getProblem).mockResolvedValue(found(null));
	expect(await previewOf()).toMatchObject({ description: 'A problem of IMO' });
});

it('keeps the language when it redirects to the canonical address', async () => {
	await expect(loadAt('/problem/7zag58sf82ns?lang=ru')).rejects.toMatchObject({
		status: 308,
		location: '/problem/imo-1988-6?lang=ru'
	});
});

// was: the key was printed as it is stored, "$\\frac{1}{4}$"
it('reveals the answer as HTML, its mathematics typeset', async () => {
	vi.mocked(getProblem).mockResolvedValue({ id: 'p', hasAnswer: true } as never);
	vi.mocked(revealAnswer).mockResolvedValue({
		type: 'expression:scalar',
		accepted: ['$\\frac{1}{4}$', '0.25'],
		choices: null,
		note: 'Either form'
	});
	expect(await revealAt('/problem/x-1')).toMatchObject({
		problemId: 'p',
		answer: {
			acceptedHtml: [expect.stringContaining('class="katex"'), '0.25'],
			note: 'Either form'
		}
	});
});

// was: "E", and the reader looked for the option it stands for
it('reveals an option with what it says, in the text the reader sees', async () => {
	const statementHtml = withOptions('<p>Text.</p>', [
		{ label: 'A', html: '12' },
		{ label: 'B', html: '24' }
	]);
	vi.mocked(getProblem).mockResolvedValue({ id: 'p', hasAnswer: true, statementHtml } as never);
	const accepting = (...accepted: string[]) =>
		vi
			.mocked(revealAnswer)
			.mockResolvedValue({ type: 'select:single', accepted, choices: ['A', 'B'], note: null });
	accepting('B');
	expect(await revealAt('/problem/x-1?/reveal&lang=ru')).toMatchObject({
		answer: { acceptedHtml: ['(B) 24'] }
	});
	expect(getProblem).toHaveBeenLastCalledWith('x-1', { language: 'ru' });
	// options within the text, or none on file
	accepting('C');
	expect(await revealAt('/problem/x-1')).toMatchObject({ answer: { acceptedHtml: ['C'] } });
});

// was: the result of "Prove that ..." behind a button
it('reveals nothing of a problem that has no answer to show, whoever asks', async () => {
	vi.mocked(revealAnswer).mockClear();
	vi.mocked(getProblem).mockResolvedValue({ id: 'p', hasAnswer: false } as never);
	expect(await revealAt('/problem/isl-1975-3')).toEqual({ problemId: 'p', answer: null });
	expect(revealAnswer).not.toHaveBeenCalled();
});
