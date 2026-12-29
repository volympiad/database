import { expect, it } from 'vitest';
import { reportHref } from './report.ts';
import type { Appearance } from './vodb-model.ts';

it('opens a form with the name of the problem and the address of the text the reader sees', () => {
	const formOf = (isDefaultText: boolean) =>
		new URL(
			reportHref({
				title: 'IMO 2013 Problem 3',
				appearance: { slug: 'imo-2013-3' } as Appearance,
				isDefaultText,
				statementLanguage: 'bg'
			})
		);
	const form = formOf(true);
	expect(form.origin + form.pathname).toBe('https://github.com/volympiad/database/issues/new');
	expect(form.searchParams.get('title')).toBe('Mistake in IMO 2013 Problem 3');
	expect(form.searchParams.get('body')).toContain(
		'IMO 2013 Problem 3\nhttps://db.volympiad.org/problem/imo-2013-3\n'
	);
	expect(formOf(false).searchParams.get('body')).toContain('/problem/imo-2013-3?lang=bg\n');
});
