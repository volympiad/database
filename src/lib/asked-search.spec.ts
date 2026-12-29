import { describe, expect, it } from 'vitest';
import { readSearch } from './asked-search.ts';
import { PARAM, serializeSearch } from './search-params.ts';
import { COMPETITIONS, PAPERS, TOPICS } from './server/backends/names.testdata.ts';
import { createPlaceFinder } from './server/backends/place-names.ts';
import { createQueryReader, understood, yearsOf } from './server/backends/query-reading.ts';
import { createTopicNames } from './server/backends/topic-names.ts';

const read = createQueryReader(
	COMPETITIONS,
	createTopicNames(TOPICS),
	createPlaceFinder(COMPETITIONS, PAPERS, []),
	yearsOf(PAPERS)
);

async function readAddress(address: string) {
	const { asked, meaning } = await readSearch(new URLSearchParams(address), async (filters) =>
		understood(filters, read)
	);
	return {
		asked: serializeSearch({ filters: asked }),
		meaning: serializeSearch({ filters: meaning })
	};
}

/** The address after a form is sent that shows the search `address`, with these fields changed. */
async function send(address: string, changes: Record<string, string>): Promise<string> {
	const { meaning } = await readAddress(address);
	// the field has the words as they were typed
	const fields = new URLSearchParams(meaning);
	fields.set(PARAM.q, new URLSearchParams(address).get(PARAM.q) ?? '');
	fields.set(PARAM.before, address);
	for (const [name, value] of Object.entries(changes)) fields.set(name, value);
	return (await readAddress(fields.toString())).asked;
}

describe('a search in an address', () => {
	it('keeps its words, beside the filters they are read as', async () => {
		expect(await readAddress('q=AIME+2020')).toEqual({
			asked: 'q=AIME+2020',
			meaning: 'competition=aime&from=2020&to=2020'
		});
	});

	it('has no filter that its words take the place of', async () => {
		const { asked } = await readAddress('q=AIME+2020&competition=usamo&from=1990&topic=geometry');
		expect(asked).toBe('q=AIME+2020&topic=geometry');
		const problem = await readAddress('q=imo+1988+p6&competition=usamo&answer=proof');
		expect(problem.asked).toBe('q=imo+1988+p6&answer=proof');
	});
});

describe('a sent form', () => {
	// was: "AIME 2020" and then "IMO 1988 Problem 6" found nothing, in the AIME of 2020
	it('drops the filters of the words before when others are typed', async () => {
		expect(await send('q=AIME+2020', { q: 'IMO 1988 Problem 6' })).toBe('q=IMO+1988+Problem+6');
		expect(await send('q=AIME+2020', { q: 'triangle' })).toBe('q=triangle');
		expect(await send('q=easy+usamo+geometry', { q: '' })).toBe('');
	});

	it('keeps the filters that were set by hand', async () => {
		expect(await send('q=AIME+2020&topic=geometry&answer=integer', { q: 'usamo' })).toBe(
			'q=usamo&topic=geometry&answer=integer'
		);
		// "circles" is a part of the geometry that was chosen
		expect(await send('q=circles&topic=geometry', { q: 'triangle' })).toBe(
			'q=triangle&topic=geometry'
		);
		expect(await send('q=triangle&competition=usamo', { q: 'circle' })).toBe(
			'q=circle&competition=usamo'
		);
	});

	it('keeps the words when a filter beside them changes', async () => {
		expect(await send('q=AIME+2020', { answer: 'integer' })).toBe('q=AIME+2020&answer=integer');
		expect(await send('q=AIME+2020', {})).toBe('q=AIME+2020');
	});

	it('takes the filters of the words as set by hand once one of them changes', async () => {
		expect(await send('q=AIME+2020', { to: '2022' })).toBe('competition=aime&from=2020&to=2022');
		expect(await send('q=aime+geometry+triangle', { competition: 'usamo' })).toBe(
			'q=triangle&competition=usamo&topic=geometry'
		);
		// "fermat" is a contest only by itself
		expect(await send('q=fermat', { topic: 'algebra' })).toBe(
			'competition=can-fermat&topic=algebra'
		);
	});

	it('takes a filter that is changed together with the words', async () => {
		expect(await send('q=AIME+2020', { q: 'triangle', answer: 'integer' })).toBe(
			'q=triangle&answer=integer'
		);
	});
});
