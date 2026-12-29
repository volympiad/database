/** Search with a problem beside the list: choosing, going back, the keyboard, and what is sent. */
import type { Page } from '@playwright/test';
import { expect, expectNoSidewaysScroll, interactive, open, PHONE, test } from './support.ts';

const LIST = '/search?competition=amc8&from=2010&to=2010&sort=oldest';
/** A label, and what the option says where options are held apart from the text. */
const ANSWER = /^\s*([A-E]|\([A-E]\) .+)\s*$/;
const chosen = (slug: string) => `${LIST}&problem=${slug}`;

const preview = (page: Page) => page.getByTestId('preview');
const title = (page: Page) => preview(page).getByRole('heading', { level: 2 });
const row = (page: Page, name: string) =>
	page.getByTestId('results').getByRole('link', { name, exact: true });

test.describe('search on a wide screen', () => {
	test('shows the first problem, then the one chosen, and goes back', async ({ page }) => {
		await open(page, LIST);
		await expect(title(page)).toHaveText('2010 AMC 8 Problem 1');
		await expect(row(page, '2010 AMC 8 Problem 1')).toHaveAttribute('aria-current', 'true');

		await row(page, '2010 AMC 8 Problem 3').click();
		await expect(page).toHaveURL(chosen('amc8-2010-3'));
		await expect(title(page)).toHaveText('2010 AMC 8 Problem 3');
		await expect(preview(page).locator('.vo-statement')).toBeVisible();
		await expect(page.getByTestId('results').locator('[aria-current]')).toHaveText(
			'2010 AMC 8 Problem 3'
		);
		await expect(page).toHaveTitle(/^2010 AMC 8 Problem 3/);

		await row(page, '2010 AMC 8 Problem 5').click();
		await expect(title(page)).toHaveText('2010 AMC 8 Problem 5');
		await page.goBack();
		await expect(page).toHaveURL(chosen('amc8-2010-3'));
		await expect(title(page)).toHaveText('2010 AMC 8 Problem 3');
		await page.goBack();
		await expect(page).toHaveURL(LIST);
		await expect(title(page)).toHaveText('2010 AMC 8 Problem 1');
		await page.goForward();
		await expect(title(page)).toHaveText('2010 AMC 8 Problem 3');

		await page.reload();
		await interactive(page);
		await expect(title(page)).toHaveText('2010 AMC 8 Problem 3');
		await title(page).getByRole('link').click();
		await expect(page).toHaveURL('/problem/amc8-2010-3');
	});

	test('keeps the place in the list, and does not load the list again', async ({ page }) => {
		await open(page, LIST);
		const middle = page.getByTestId('result').nth(9).getByRole('link');
		await middle.evaluate((link) => link.scrollIntoView({ block: 'center' }));
		const before = await page.evaluate(() => window.scrollY);
		expect(before).toBeGreaterThan(0);
		const data = page.waitForResponse((response) => response.url().includes('__data.json'));
		await middle.click();
		expect(await (await data).text()).not.toContain('"rows"');
		await expect(title(page)).toHaveText((await middle.innerText()).trim());
		expect(await page.evaluate(() => window.scrollY)).toBe(before);
		await expect(title(page)).toBeInViewport();
	});

	test('a row at the end of the page shows its problem from the title on', async ({ page }) => {
		// so low that every problem is as tall as its box may be, and the footer would push it up
		await page.setViewportSize({ width: 1280, height: 480 });
		await open(page, LIST);
		await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
		const last = page.getByTestId('result').last().getByRole('link');
		await last.click();
		await expect(title(page)).toHaveText((await last.innerText()).trim());
		const header = (await page.getByRole('banner').boundingBox())!;
		await expect
			.poll(async () => (await title(page).boundingBox())!.y)
			.toBeGreaterThanOrEqual(header.y + header.height);
		await expect(last).toBeInViewport();
	});

	test('is worked with the keyboard', async ({ page }) => {
		await open(page, LIST);
		await row(page, '2010 AMC 8 Problem 1').focus();
		await page.keyboard.press('ArrowUp');
		await expect(row(page, '2010 AMC 8 Problem 1')).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('ArrowDown');
		await expect(row(page, '2010 AMC 8 Problem 3')).toBeFocused();
		// the problem follows without Enter, which only comes before it
		await expect(title(page)).toHaveText('2010 AMC 8 Problem 3');
		await expect(page).toHaveURL(chosen('amc8-2010-3'));
		await expect(row(page, '2010 AMC 8 Problem 3')).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Enter');
		await expect(title(page)).toHaveText('2010 AMC 8 Problem 4');
		await expect(row(page, '2010 AMC 8 Problem 4')).toBeFocused();
	});

	// was: twenty presses of Tab between the filters and the problem
	test('the list is one stop of the Tab key, at the row that was read last', async ({ page }) => {
		await open(page, chosen('amc8-2010-3'));
		await expect(page.getByTestId('results').locator('a:visible[tabindex="-1"]')).toHaveCount(19);
		// the order, the last field before the list
		await page.getByLabel('Sort').focus();
		await page.keyboard.press('Tab');
		await expect(row(page, '2010 AMC 8 Problem 3')).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(page.getByTestId('next-page')).toBeFocused();
	});

	// was: a shape beside every problem, which is a hint, then only where topics were asked for
	test('has no shape beside a problem, whatever was asked for', async ({ page }) => {
		for (const address of ['/search?q=triangle', '/search?topic=algebra&topic=geometry']) {
			await open(page, address);
			await expect(page.getByTestId('result').first()).toBeVisible();
			await expect(page.getByTestId('results').getByRole('img')).toHaveCount(0);
			await expect(page.getByTestId('results').locator('[data-subject]')).toHaveCount(0);
		}
	});

	test('a row says how hard a problem is, and its type only where the types differ', async ({
		page
	}) => {
		await open(page, '/search?q=circle');
		const facts = page.getByTestId('result').first().getByTestId('facts');
		await expect(facts).toContainText(/Difficulty\s+\d+\.\d/);
		await open(page, '/search?q=circle&competition=aime');
		await expect(facts).toHaveText(/^\s*Difficulty\s+\d+\.\d\s*$/);
	});

	test('sends an answer when it is asked for, and only for that problem', async ({
		page,
		request
	}) => {
		for (const address of [LIST, chosen('amc8-2010-3')]) {
			const html = await (await request.get(address)).text();
			expect(html).not.toContain('answer-value');
			expect(html).not.toMatch(/"?accepted(Html)?"?:/);
		}
		await open(page, chosen('amc8-2010-3'));
		await preview(page).getByRole('button', { name: 'Show answer' }).click();
		await expect(preview(page).getByTestId('answer-value')).toHaveText(ANSWER);
		await expect(page).toHaveURL(chosen('amc8-2010-3'));

		await row(page, '2010 AMC 8 Problem 4').click();
		await expect(title(page)).toHaveText('2010 AMC 8 Problem 4');
		await expect(page.getByTestId('answer-value')).toHaveCount(0);
	});

	test('a new search or page starts without a choice', async ({ page }) => {
		await open(page, chosen('amc8-2010-3'));
		await page.getByTestId('next-page').click();
		await expect(page).toHaveURL(/&sort=oldest&cursor=[\w-]+$/);
		await open(page, chosen('amc8-2010-3'));
		await page.getByRole('button', { name: 'Search' }).click();
		await expect(page).toHaveURL(LIST);
	});

	test('an address with another spelling of the problem, or none, is put right', async ({
		page
	}) => {
		await open(page, `${LIST}&problem=no-such-problem`);
		await expect(page).toHaveURL(LIST);
		await open(page, '/search?problem=AMC8-2010-3&q=circle');
		await expect(page).toHaveURL('/search?q=circle&problem=amc8-2010-3');
		// chosen from another list than the one beside it
		await expect(title(page)).toHaveText('2010 AMC 8 Problem 3');
	});
});

test.describe('search on a phone', () => {
	test.use({ viewport: PHONE });

	test('a result opens its problem page, and back leads to the list', async ({ page }) => {
		await open(page, LIST);
		await expect(preview(page)).toBeHidden();
		await row(page, '2010 AMC 8 Problem 3').click();
		await expect(page).toHaveURL('/problem/amc8-2010-3');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('2010 AMC 8 Problem 3');
		await page.goBack();
		await expect(page).toHaveURL(LIST);
		await expect(row(page, '2010 AMC 8 Problem 3')).toBeVisible();
	});

	test('an address from a wide screen shows the problem and the way to its list', async ({
		page
	}) => {
		await open(page, chosen('amc8-2010-3'));
		await expect(title(page)).toHaveText('2010 AMC 8 Problem 3');
		await expect(title(page)).toBeInViewport();
		await expect(page.getByTestId('results')).toBeHidden();
		await expectNoSidewaysScroll(page);
		await page.getByRole('link', { name: 'Back to results' }).click();
		await expect(page).toHaveURL(LIST);
		await expect(page.getByTestId('results')).toBeVisible();
	});
});

test.describe('search with a chosen problem, without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('works by its links and its form', async ({ page }) => {
		await page.goto(LIST);
		await row(page, '2010 AMC 8 Problem 3').click();
		await expect(page).toHaveURL(chosen('amc8-2010-3'));
		await expect(title(page)).toHaveText('2010 AMC 8 Problem 3');
		// the answer comes with the page of the problem
		await preview(page).getByRole('button', { name: 'Show answer' }).click();
		await expect(page).toHaveURL('/problem/amc8-2010-3?/reveal');
		await expect(page.getByTestId('answer-value')).toHaveText(ANSWER);
	});
});
