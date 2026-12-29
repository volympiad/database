/** Every route answers, with the right page. */
import { expect, open, test } from './support.ts';

const ROUTES: [path: string, heading: string | RegExp][] = [
	['/', 'Virtual Olympiad Database'],
	['/search', 'Search problems'],
	['/competitions', 'Contests'],
	['/competition/amc10', 'AMC 10'],
	['/contest/amc10-2018-a', '2018 AMC 10A'],
	['/problem/amc10-2018-a-8', '2018 AMC 10A Problem 8'],
	['/about', 'About'],
	['/contribute', 'Contribute'],
	['/rights', 'Rights and corrections']
];

test.describe('every route', () => {
	for (const [path, heading] of ROUTES) {
		test(`${path} renders`, async ({ page }) => {
			const response = await open(page, path);
			expect(response?.status()).toBe(200);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
			await expect(page).toHaveTitle(/Virtual Olympiad Database$/);
			// self-hosted font and stylesheet are in effect
			await expect(page.locator('body')).toHaveCSS('font-family', /geist-sans/);
			expect(response?.headers()['content-security-policy']).toContain("default-src 'self'");
		});
	}

	test('the header links to every section and offers no log out', async ({ page }) => {
		await open(page, '/');
		const nav = page.getByRole('navigation', { name: 'Main' });
		for (const name of ['Search', 'Contests', 'About', 'Contribute']) {
			await expect(nav.getByRole('link', { name, exact: true })).toBeVisible();
		}
		await expect(page.getByText('Log out')).toHaveCount(0);
		await nav.getByRole('link', { name: 'About', exact: true }).click();
		await expect(page).toHaveURL('/about');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('About');
	});

	// was: a NUL in the place of the language answered 500
	test('there is no text to copy in what is no language', async ({ request }) => {
		for (const language of ['%00', 'x', 'fr']) {
			const response = await request.get(`/latex/${language}/amc10-2018-a-8`);
			expect(response.status(), language).toBe(404);
		}
	});

	for (const [path, heading] of [
		['/problem/no/such/problem', 'Problem not found'],
		['/contest/nope', 'Contest not found'],
		['/competition/nope', 'Contest not found'],
		['/nope', 'Page not found']
	]) {
		test(`${path} is a 404 page`, async ({ page, guard }) => {
			guard.allow(/status of 404/);
			const response = await open(page, path);
			expect(response?.status()).toBe(404);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
		});
	}
});
