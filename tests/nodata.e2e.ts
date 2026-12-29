/**
 * A deployment without data. (was: it answered every route, prose pages included, with a bare 500)
 *
 * `playwright.config.ts` starts two more servers over the same build: one whose fixture file is
 * missing and one whose database cannot be reached. Both must
 *   - fail their health check, so that a deploy check keeps such a release from going live;
 *   - still serve the pages that do not need data, above all /rights with the takedown contact;
 *   - answer every data page with an honest 503, never a 500 and never a path or stack trace.
 * The server with data must pass the same health check.
 */
import { expect, open, test } from './support.ts';

const SERVERS = [
	['no fixture file', process.env.E2E_NO_FIXTURE_URL!],
	['database unreachable', process.env.E2E_UNREACHABLE_URL!]
] as const;

const DATA_PAGES = [
	'/',
	'/search',
	'/search?q=triangle',
	'/competitions',
	'/competition/amc10',
	'/contest/amc10-2018-a',
	'/problem/amc10-2018-a-8',
	'/problem/AMC10-2018-A-8',
	'/print?q=triangle'
];

test('the server with data passes its health check', async ({ request }) => {
	const response = await request.get('/healthz');
	expect(response.status()).toBe(200);
	expect(response.headers()['cache-control']).toBe('no-store');
	const body = await response.json();
	expect(body).toEqual({
		status: 'ok',
		backend: process.env.E2E_BACKEND,
		problems: expect.any(Number)
	});
	expect(body.problems).toBeGreaterThan(3000);
});

for (const [name, origin] of SERVERS) {
	test.describe(`without data (${name})`, () => {
		// relative addresses resolve against this server, and the guard takes it as "our own host"
		test.use({ baseURL: origin });

		test('fails the health check', async ({ request }) => {
			const response = await request.get('/healthz');
			expect(response.status()).toBe(503);
			expect(await response.json()).toEqual({ status: 'unavailable' });
		});

		// the guard is what asserts that these pages log no error
		test('still serves the pages that need no data', async ({ page }) => {
			let response = await open(page, '/rights');
			expect(response?.status()).toBe(200);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rights and corrections');
			await expect(page.getByTestId('takedown-contact')).toBeVisible();
			await expect(page.getByTestId('sources-unavailable')).toBeVisible();
			await expect(page.getByTestId('sources')).toHaveCount(0);

			response = await open(page, '/about');
			expect(response?.status()).toBe(200);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText('About');
			await expect(page.getByTestId('holdings')).toHaveCount(0);

			response = await open(page, '/contribute');
			expect(response?.status()).toBe(200);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText('Contribute');
		});

		for (const path of DATA_PAGES) {
			test(`${path} is an honest 503`, async ({ page, guard }) => {
				guard.allow(/status of 503/);
				const response = await open(page, path);
				expect(response?.status()).toBe(503);
				await expect(page.getByRole('heading', { level: 1 })).toHaveText(
					'The Database is down right now'
				);
				await expect(page.getByText('Try again in a minute.')).toBeVisible();
				// the styled page with the site's own header, and a way on
				await expect(page.locator('body')).toHaveCSS('font-family', /geist-sans/);
				const reload = page.getByRole('main').getByRole('link');
				await expect(reload).toHaveText('Reload');
				await expect(reload).toHaveAttribute(
					'href',
					new URL(page.url()).pathname + new URL(page.url()).search
				);
				// who holds the rights to a problem gets to the address for that also now
				await expect(page.getByRole('link', { name: 'Rights', exact: true })).toBeVisible();
				// nothing about the server leaks into the page
				const html = await page.content();
				expect(html).not.toMatch(
					/vodb\.json|\.fixture|no-such-fixture|DATABASE_URL|postgres\.ts|ECONNREFUSED|127\.0\.0\.1/
				);
				expect(html).not.toMatch(/\bat \S+ \(|node_modules/);
			});
		}

		test('figures and the answer key are unavailable too, not broken', async ({ request }) => {
			expect((await request.get('/assets/0000000000000000.svg')).status()).toBe(503);
			const reveal = await request.post('/problem/amc10-2018-a-8?/reveal', {
				headers: { origin, accept: 'text/html' },
				form: {}
			});
			expect(reveal.status()).toBe(503);
		});

		test('a page that does not exist is still a 404', async ({ request }) => {
			expect((await request.get('/nope')).status()).toBe(404);
		});
	});
}
