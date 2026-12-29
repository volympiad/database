import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ANSWER_KINDS } from './catalogue/answer-types.ts';

/** The site: without its tests, and without the file that has the names. */
const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(
	(file) =>
		/\.(ts|svelte)$/.test(file) &&
		!file.includes('.spec.') &&
		!file.startsWith(join('lib', 'catalogue'))
);

it('no file of the site writes the name of an answer type by itself', () => {
	const names = ANSWER_KINDS.map(({ name }) => name).join('|');
	/** Such a name as a text of its own: in quotes, or between two tags. */
	const own = new RegExp(`(['"\`>])\\s*(?:${names})\\s*(?:\\1|<)`);
	expect(files.length).toBeGreaterThan(100);
	expect(files.filter((file) => own.test(readFileSync(join('src', file), 'utf8')))).toEqual([]);
});
