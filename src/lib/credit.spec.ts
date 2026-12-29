import { describe, expect, it } from 'vitest';
import { creditParts, distinctCredits } from './credit.ts';

const source = {
	credit: '© 2020 Its Holder. Text from Some Set.',
	sourceName: 'Some Set: contest collections',
	sourceHome: 'https://sets.example/some',
	licences: []
};
const textOf = (credited: Parameters<typeof creditParts>[0]) =>
	creditParts(credited)
		.map(({ text }) => text)
		.join('');
const linksOf = (credited: Parameters<typeof creditParts>[0]) =>
	creditParts(credited).flatMap(({ text, href }) => (href ? [[text, href]] : []));

describe('creditParts', () => {
	it('links the name of the source where the credit says it', () => {
		expect(creditParts(source)).toEqual([
			{ text: '© 2020 Its Holder. Text from ', href: null },
			{ text: 'Some Set', href: 'https://sets.example/some' },
			{ text: '.', href: null }
		]);
		expect(linksOf({ ...source, sourceHome: null })).toEqual([]);
	});

	// was: "Text via MathNet (MIT), CC BY 4.0. License: CC-BY-4.0 (the data set)."
	it('says a licence once, as the link to it', () => {
		const licence = {
			layer: 'copy',
			name: 'CC-BY-4.0',
			url: 'https://licence.example/by'
		} as const;
		const licensed = { ...source, licences: [licence] };
		const told = { ...licensed, credit: 'Text from Some Set (MIT), CC BY 4.0, 2024.' };
		expect(textOf(told)).toBe('Text from Some Set (MIT), CC BY 4.0, 2024.');
		expect(linksOf(told)).toEqual([
			['Some Set', 'https://sets.example/some'],
			['CC BY 4.0', 'https://licence.example/by']
		]);
		expect(textOf(licensed)).toBe(
			'© 2020 Its Holder. Text from Some Set. License: CC BY 4.0 (the data set).'
		);
		expect(linksOf(licensed)[1]).toEqual(['CC BY 4.0', 'https://licence.example/by']);
	});

	it('makes a link of an address in the wording of a holder', () => {
		const credit = 'Source: MCCME, http://www.problems.ru. Text from Some Set.';
		expect(textOf({ ...source, credit })).toBe('Source: MCCME, problems.ru. Text from Some Set.');
		expect(linksOf({ ...source, credit })[0]).toEqual(['problems.ru', 'http://www.problems.ru']);
	});
});

// was: "© International Mathematical Olympiad. Topics by Arquimedes, CC BY 4.0. © International Mathematical Olympiad."
it('says each credit of a sheet once', () => {
	const holder = '© Its Holder.';
	const more = '© Its Holder. Text from Some Set.';
	expect(distinctCredits([holder, null, more, holder, 'Source: MCCME.'])).toEqual([
		more,
		'Source: MCCME.'
	]);
});
