import { expect, it, vi } from 'vitest';
import { answerKey } from './answer-key.ts';
import { revealAnswer } from './vodb.ts';

vi.mock('./vodb.ts', () => ({ revealAnswer: vi.fn() }));

const asked = (name: string, answerType: 'proof' | 'number:integer' | 'select:single' | null) => ({
	name,
	problem: { id: `id-${name}`, answerType }
});

it('has a line for each problem with an answer, in the order of the list', async () => {
	const KEYS = new Map([
		['id-1', ['80']],
		['id-2', ['A', 'C']]
	]);
	vi.mocked(revealAnswer).mockImplementation(async (id) => {
		const accepted = KEYS.get(id);
		return accepted ? { type: 'number:integer', accepted, choices: null, note: null } : null;
	});
	const lines = await answerKey([
		asked('1', 'number:integer'),
		asked('2', 'select:single'),
		asked('3', null)
	]);
	expect(lines).toEqual([
		{ name: '1', html: '80' },
		{ name: '2', html: 'A or C' }
	]);
});

it('never asks for the result of a proof', async () => {
	vi.mocked(revealAnswer).mockClear();
	expect(await answerKey([asked('1', 'proof')])).toEqual([]);
	expect(revealAnswer).not.toHaveBeenCalled();
});
