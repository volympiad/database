/**
 * What is true of the imported data in the local database: rows the import held back are nowhere on
 * the site, and every statement it shows is sound.
 */
import postgres from 'postgres';
import { localUrl } from '../scripts/lib/local-postgres.ts';
import { expect, filterMenu, open, test } from './support.ts';

// was: legacy rows that held a solution where the statement belongs. The import keeps them as drafts in this library of
// one origin; the whole library publishes this one with the text of another
test.describe('a problem that is not published', () => {
	const DRAFT = '/problem/amc8-2008-14';

	test('has no page, and its paper does not lead to it', async ({ page, guard }) => {
		guard.allow(/status of 404/);
		expect((await open(page, DRAFT))?.status()).toBe(404);
		await open(page, '/contest/amc8-2008');
		await expect(page.getByTestId('problem-card').first()).toBeVisible();
		await expect(page.locator(`a[href="${DRAFT}"]`)).toHaveCount(0);
	});

	test('gives away neither its text nor its key', async ({ page, request }) => {
		await open(page, '/search?q=%22ways+to+place+the+remaining%22');
		await expect(page.getByTestId('result-count')).toContainText('0 problems');
		const reveal = await request.post(`${DRAFT}?/reveal`, {
			headers: { origin: new URL(page.url()).origin, accept: 'text/html' },
			form: {}
		});
		expect(reveal.status()).toBe(404);
	});
});

test.describe('the whole library', () => {
	test.use({ baseURL: process.env.E2E_LIBRARY_URL });

	// the lists of the small one are seen at a glance
	test('a long list of a filter is typed into', async ({ page, request }) => {
		test.skip((await request.get('/healthz')).status() !== 200, 'no whole library here');
		await open(page, '/search');
		const { button, boxes, field } = filterMenu(page, 'Topic');
		await button.click();
		await expect(field).toBeFocused();
		await expect(field).toHaveAccessibleName('Find in topic');
		const all = await boxes.count();
		await page.keyboard.type('trigonometr');
		await expect(boxes).not.toHaveCount(all);
		const first = boxes.first();
		const slug = await first.getAttribute('value');
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(`/search?topic=${encodeURIComponent(slug!)}`);
		await expect(field).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(field).toBeHidden();
		await expect(button).toBeFocused();
	});
});

test('no statement in the whole database carries unrendered TeX', async () => {
	// read as the site reads it, so what it cannot see is not counted
	const sql = postgres(localUrl('site_local', 'site'), { max: 1 });
	try {
		const [counts] = await sql`
			select count(*)::integer as shown,
			       count(*) filter (where concat(html, options) ~ 'katex-error|cc0000|math-error')::integer
			         as broken
			from vodb.statement_renders`;
		expect(counts.shown).toBeGreaterThan(3000);
		expect(counts.broken).toBe(0);
	} finally {
		await sql.end();
	}
});
