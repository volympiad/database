/** The shell around every page: theme, header and menu, headings, the policy for assets. */
import {
	expect,
	expectNoSidewaysScroll,
	holdScripts,
	interactive,
	open,
	PHONE,
	test
} from './support.ts';

test.describe('shell', () => {
	test('toggles and remembers the dark theme', async ({ page }) => {
		await open(page, '/');
		const html = page.locator('html');
		await expect(html).not.toHaveClass(/dark/);
		await page.getByRole('button', { name: 'Toggle theme' }).click();
		await expect(html).toHaveClass(/dark/);
		await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(21, 21, 21)');
		await page.reload();
		await expect(html).toHaveClass(/dark/);
	});

	// was: they looked ready, and a click before the scripts had loaded did nothing
	test('the controls that need script are disabled until it listens', async ({ page }) => {
		const release = await holdScripts(page);
		await page.setViewportSize(PHONE);
		await page.goto('/');
		const theme = page.getByRole('button', { name: 'Toggle theme' });
		const menu = page.getByRole('button', { name: 'Toggle menu' });
		await expect(theme).toBeDisabled();
		await expect(menu).toBeDisabled();

		release();
		await interactive(page);
		await theme.click();
		await expect(page.locator('html')).toHaveClass(/dark/);
		await menu.click();
		await expect(page.getByRole('navigation', { name: 'Mobile' })).toBeVisible();
	});

	// was: nothing at all, as if the click had been missed
	test('a page that is slow to come shows that it is on its way', async ({ page }) => {
		await open(page, '/competitions');
		const gate = Promise.withResolvers<void>();
		await page.route('**/__data.json*', async (route) => {
			await gate.promise;
			await route.continue();
		});
		const main = page.getByRole('main');
		await page.getByTestId('well-known').getByRole('link', { name: /^AIME/ }).click();
		await expect(main).toHaveCSS('opacity', '0.5');
		gate.resolve();
		await expect(page).toHaveURL('/competition/aime');
		await expect(main).toHaveCSS('opacity', '1');
	});

	test.describe('with a dark system theme', () => {
		test.use({ colorScheme: 'dark' });

		test('follows the system theme on a first visit', async ({ page }) => {
			await open(page, '/about');
			await expect(page.locator('html')).toHaveClass(/dark/);
		});
	});

	test('names the site beside its logo, in short on a phone', async ({ page }) => {
		await open(page, '/about');
		const home = page.getByRole('banner').getByRole('link', { name: 'Virtual Olympiad Database' });
		await expect(home).toHaveText(/Virtual Olympiad\s+Database/, { useInnerText: true });
		await page.setViewportSize(PHONE);
		await expect(home).toHaveText(/^\s*VO\s+Database\s*$/, { useInnerText: true });
		await expect(home.locator('svg')).toBeVisible();
		await home.click();
		await expect(page).toHaveURL('/');
	});

	test('has a working menu on a phone', async ({ page }) => {
		await page.setViewportSize(PHONE);
		await open(page, '/');
		await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
		await page.getByRole('button', { name: 'Toggle menu' }).click();
		const menu = page.getByRole('navigation', { name: 'Mobile' });
		await expect(menu).toBeVisible();
		await menu.getByRole('link', { name: 'Contests' }).click();
		await expect(page).toHaveURL('/competitions');
		await expect(menu).toBeHidden();
		// nothing overflows sideways
		await expectNoSidewaysScroll(page);
	});

	test('a statement page does not overflow a phone', async ({ page }) => {
		await page.setViewportSize(PHONE);
		await open(page, '/contest/amc10-2018-a');
		await expectNoSidewaysScroll(page);
	});

	test('serves a figure placeholder or drawing with a locked-down policy', async ({ request }) => {
		const page = await (await request.get('/problem/amc10-2016-a-11')).text();
		const src = page.match(/\/assets\/[0-9a-f]+\.svg/)![0];
		const response = await request.get(src);
		expect(response.status()).toBe(200);
		expect(response.headers()['content-type']).toBe('image/svg+xml');
		expect(response.headers()['content-security-policy']).toContain("default-src 'none'");
		expect(await response.text()).toContain('<svg');
		expect((await request.get('/assets/0000000000000000.svg')).status()).toBe(404);
	});

	// was: 12 px lower on the pages with buttons beside the path, so that it jumped from a contest to its paper
	test('the title below a path begins at one height', async ({ page }) => {
		await page.setViewportSize({ width: 1366, height: 860 });
		const tops: number[] = [];
		for (const path of ['/competition/amc10', '/contest/amc10-2018-a', '/problem/amc10-2018-a-8']) {
			await open(page, path);
			tops.push((await page.getByRole('heading', { level: 1 }).boundingBox())!.y);
		}
		expect(tops).toEqual([tops[0], tops[0], tops[0]]);
	});

	test('headings do not skip a level and the page has a skip link', async ({ page }) => {
		for (const path of ['/search', '/contest/amc10-2018-a', '/', '/problem/amc10-2018-a-8']) {
			await open(page, path);
			const levels = await page
				.locator('h1, h2, h3, h4, h5, h6')
				.evaluateAll((headings) => headings.map((heading) => Number(heading.tagName[1])));
			expect(levels[0], path).toBe(1);
			for (let index = 1; index < levels.length; index++) {
				expect(
					levels[index] - levels[index - 1],
					`${path}: ${levels.join(' ')}`
				).toBeLessThanOrEqual(1);
			}
		}
		await open(page, '/contest/amc10-2018-a');
		await page.keyboard.press('Tab');
		const skip = page.getByRole('link', { name: 'Skip to content' });
		await expect(skip).toBeFocused();
		await expect(skip).toBeInViewport();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL('/contest/amc10-2018-a#main');
		await expect(page.locator('main#main')).toBeFocused();
		// was: the page had moved up, and the next link was half under the header
		await page.keyboard.press('Tab');
		const first = page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link').first();
		await expect(first).toBeFocused();
		const header = (await page.getByRole('banner').boundingBox())!;
		const link = (await first.boundingBox())!;
		expect(link.y).toBeGreaterThanOrEqual(header.y + header.height);
	});
});

// was: the header was 11 px wider than a window of 768 px, and a long name wider than one of 640
test.describe('shell at the widths where its layout changes', () => {
	for (const width of [640, 768, 1024]) {
		test(`nothing is wider than ${width} px`, async ({ page }) => {
			await page.setViewportSize({ width, height: 900 });
			for (const path of ['/', '/search', '/competitions', '/contest/amc10-2018-a', '/about']) {
				await open(page, path);
				await expectNoSidewaysScroll(page);
			}
		});
	}
});

// was: a page of a few lines could be scrolled
test('the footer of a short page stands at the bottom of the window', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 1100 });
	await open(page, '/competitions?q=no+such+contest');
	const [content, bottom] = await page.evaluate(() => [
		document.documentElement.scrollHeight,
		document.querySelector('footer')!.getBoundingClientRect().bottom
	]);
	expect(content).toBe(1100);
	expect(bottom).toBe(1100);
});

// was: to look something up one went back to the start
test.describe('the search field in the header', () => {
	test('is on every page but those that have one of their own', async ({ page }) => {
		const field = page.getByRole('banner').getByLabel('Search for');
		for (const path of ['/competitions', '/contest/amc10-2018-a', '/problem/amc10-2018-a-8']) {
			await open(page, path);
			await expect(field, path).toBeVisible();
		}
		await field.fill('cyclic quadrilateral');
		await field.press('Enter');
		await expect(page).toHaveURL('/search?q=cyclic+quadrilateral');
		for (const path of ['/search', '/']) {
			await open(page, path);
			await expect(page.getByLabel('Search for'), path).toHaveCount(1);
			await expect(field, path).toHaveCount(0);
		}
	});

	test('"/" goes to it from anywhere, and on a phone to the search', async ({ page }) => {
		for (const path of ['/contest/amc10-2018-a', '/']) {
			await open(page, path);
			await page.keyboard.press('/');
			await expect(page.getByLabel('Search for'), path).toBeFocused();
			await expect(page.getByLabel('Search for'), path).toHaveValue('');
		}
		await page.setViewportSize(PHONE);
		await open(page, '/contest/amc10-2018-a');
		await page.keyboard.press('/');
		await expect(page).toHaveURL('/search');
	});
});

test.describe('shell on a phone', () => {
	test.use({ viewport: PHONE });

	test('the prose pages fit the screen, the list of sources included', async ({ page }) => {
		for (const path of ['/rights', '/about', '/contribute', '/', '/competitions', '/search']) {
			await open(page, path);
			await expectNoSidewaysScroll(page);
		}
	});

	// was: the menu button was 22 px wide
	test('the menu button is a comfortable target', async ({ page }) => {
		await open(page, '/');
		const box = (await page.getByRole('button', { name: 'Toggle menu' }).boundingBox())!;
		expect(box.width).toBeGreaterThanOrEqual(36);
		expect(box.height).toBeGreaterThanOrEqual(36);
	});
});

test.describe('shell without JavaScript, on a phone', () => {
	test.use({ javaScriptEnabled: false, viewport: PHONE });

	// was: the menu button did nothing and the header offered no way on
	test('the header links to every section', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByRole('button', { name: 'Toggle menu' })).toBeHidden();
		const nav = page.getByRole('navigation', { name: 'Main (no script)' });
		for (const name of ['Search', 'Contests', 'About', 'Contribute']) {
			await expect(nav.getByRole('link', { name, exact: true })).toBeVisible();
		}
		await expectNoSidewaysScroll(page);
		await nav.getByRole('link', { name: 'Contests', exact: true }).click();
		await expect(page).toHaveURL('/competitions');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Contests');
	});
});
