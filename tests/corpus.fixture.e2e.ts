/** What is true of the fixture's own rows: which are listed without a text, and that all others are sound. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { statementDefect } from '../scripts/lib/defects.ts';
import type { FixtureData } from '../src/lib/server/backends/fixture-format.ts';
import { expect, open, test } from './support.ts';

test.describe('rows without a text', () => {
	test('shows a link-only problem without its statement', async ({ page }) => {
		await open(page, '/problem/amc12-2017-b-11');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('2017 AMC 12B Problem 11');
		await expect(page.getByTestId('link-only')).toBeVisible();
		await expect(page.locator('.vo-statement')).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Copy LaTeX' })).toHaveCount(0);
		await expect(
			page.getByTestId('link-only').getByRole('link', { name: /Read it at/ })
		).toHaveAttribute('href', /^https:\/\//);
	});
});

// was: a black drawing that is not made from code stood on the dark page as it was
test.describe('figures in the dark theme', () => {
	test.use({ colorScheme: 'dark' });

	test('every figure is light on the page, a scan as well', async ({ page }) => {
		for (const [path, kind] of [
			['/problem/amc10-2016-a-11', 'asymptote'],
			['/problem/aime-2002-i-2', 'image']
		]) {
			await open(page, path);
			const figure = page.locator(`.vo-figure[data-kind="${kind}"] img`);
			await expect(figure).toHaveCSS('filter', /invert\(1\)/);
			// the paper of a scan, black by then, gives way to the page
			await expect(figure).toHaveCSS('mix-blend-mode', 'screen');
		}
	});
});

// was: three legacy rows held a solution or a cross-reference where the statement belongs
test.describe('legacy rows that are not statements', () => {
	const BROKEN: [path: string, text: string, key: string][] = [
		// the solution, ending in a boxed "(C) 4"
		['/problem/amc8-2008-14', 'ways to place the remaining', 'C'],
		['/problem/amc12-2007-b-24', 'Also refer to', 'D'],
		['/problem/amc12-2015-b-4', 'just with different names', 'B']
	];

	for (const [path, text] of BROKEN) {
		test(`${path} is listed without its text`, async ({ page, request }) => {
			await open(page, path);
			await expect(page.getByTestId('link-only')).toBeVisible();
			await expect(page.locator('.vo-statement')).toHaveCount(0);
			await expect(
				page.getByTestId('link-only').getByRole('link', { name: /Read it at/ })
			).toHaveAttribute('href', /^https:\/\//);
			// the text is not sent at all: not in the page, not in its data, not in its paper
			const paper = path.replace('/problem/', '/contest/').replace(/-\d+$/, '');
			const latex = path.replace('/problem/', '/latex/en/');
			expect((await request.get(latex)).status()).toBe(404);
			for (const url of [path, `${path}/__data.json`, paper, latex]) {
				const body = await (await request.get(url)).text();
				expect(body, url).not.toContain(text);
				expect(body, url).not.toContain('boxed');
			}
		});
	}

	test('the answer that was printed in a statement is behind its button again', async ({
		page
	}) => {
		await open(page, '/problem/amc8-2008-14');
		await expect(page.getByText('(C)')).toHaveCount(0);
		await expect(page.getByTestId('answer-value')).toHaveCount(0);
		await page.getByRole('button', { name: 'Show answer' }).click();
		await expect(page.getByTestId('answer-value')).toHaveText('C');
	});

	test('their text cannot be found by searching', async ({ page }) => {
		await open(page, '/search?q=%22ways+to+place+the+remaining%22');
		await expect(page.getByTestId('result-count')).toContainText('0 problems');
		await open(page, '/search?q=%22just+with+different+names%22');
		await expect(page.getByTestId('result-count')).toContainText('0 problems');
	});
});

test('no statement in the whole database carries unrendered TeX or a broken row', async () => {
	// the descriptions above and in problem.e2e.ts for the whole corpus, read from the file the server under test serves
	const file = join(process.env.VODB_FIXTURE_DIR ?? '.fixture', 'vodb.json');
	const fixture = JSON.parse(readFileSync(file, 'utf8')) as FixtureData;
	expect(fixture.meta.counts.katexErrors).toBe(0);
	let displayed = 0;
	const bad: string[] = [];
	for (const problem of fixture.problems) {
		for (const statement of problem.statements) {
			if (problem.provenance.displayPolicy !== 'full' || statement.html === '') {
				// what is not displayed is not stored either
				if (problem.provenance.displayPolicy !== 'full' && statement.html !== '') {
					bad.push(`${problem.id}: link-only row keeps its text`);
				}
				continue;
			}
			displayed++;
			if (/katex-error|cc0000/.test(statement.html)) bad.push(`${problem.id}: unrendered TeX`);
			const defect = statementDefect({ source: statement.source, texErrors: 0 }, problem.answer);
			if (defect) bad.push(`${problem.id}: ${defect}`);
		}
	}
	expect(displayed).toBeGreaterThan(3000);
	expect(bad).toEqual([]);
});
