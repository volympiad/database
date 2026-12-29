/** Problems on paper: the results of a search as a sheet, and the list itself without its controls. */
import type { Page } from '@playwright/test';
import { expect, expectNoSidewaysScroll, open, PHONE, test } from './support.ts';

/** A paper of which the fixture and the small library in Postgres have every problem. */
const LIST = '/search?competition=amc8&from=2012&to=2012&sort=oldest';
/** The options of a problem are a list as well. */
const onSheet = (page: Page) => page.locator('[data-testid="sheet"] > li');

test('the problems of a search are printed in full, numbered and credited', async ({ page }) => {
	await open(page, LIST);
	await page.getByRole('link', { name: 'Print', exact: true }).click();
	await expect(page).toHaveURL(LIST.replace('/search', '/print'));
	// was: "Search" on every sheet
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('AMC 8, 2012');
	const problems = onSheet(page);
	// was: the 20 of one page of results
	await expect(problems).toHaveCount(25);
	await expect(problems.first()).toContainText(/1\.\s*2012 AMC\s8 Problem\s1/);
	await expect(page.locator('.vo-statement:visible')).toHaveCount(25);
	// nothing that would spoil a problem: no subject, difficulty or answer below its text
	await expect(problems.first()).not.toContainText(/Algebra|Difficulty|Answer/);

	await page.emulateMedia({ media: 'print' });
	await expect(page.getByTestId('print-credit')).toContainText('Mathematical Association');
	const main = page.getByRole('main');
	for (const hidden of [
		page.getByRole('banner'),
		page.getByRole('contentinfo'),
		main.getByRole('button'),
		main.getByRole('link')
	]) {
		await expect(hidden.filter({ visible: true })).toHaveCount(0);
	}

	await page.emulateMedia({ media: 'screen' });
	await page.getByRole('link', { name: 'Back to results' }).click();
	await expect(page).toHaveURL(LIST);
});

test('a sheet has the first 20, 50 or 100 problems of a long list', async ({ page }) => {
	await open(page, '/print?competition=aime');
	const sizes = page.getByRole('navigation', { name: 'Number of problems' });
	for (const size of [20, 50, 100]) {
		await sizes.getByRole('link', { name: `First ${size}`, exact: true }).click();
		await expect(onSheet(page)).toHaveCount(size);
		await expect(sizes.locator('[aria-current]')).toHaveText(`First ${size}`);
		await expect(page.getByTestId('facts')).toHaveText(new RegExp(`^${size} of [\\d,]+ problems$`));
	}
});

test('a problem is left out of a sheet, and put back', async ({ page }) => {
	await open(page, LIST.replace('/search', '/print'));
	await page.getByRole('button', { name: 'Leave out 2012 AMC 8 Problem 2', exact: true }).click();
	await expect(onSheet(page)).toHaveCount(24);
	await expect(onSheet(page).nth(1)).toContainText(/2\.\s*2012 AMC\s8 Problem\s3/);
	await page.getByRole('button', { name: 'Put back 1' }).click();
	await expect(onSheet(page)).toHaveCount(25);
});

test('the answers come when they are asked for, for what is on the sheet', async ({
	page,
	request
}) => {
	const address = LIST.replace('/search', '/print');
	expect(await (await request.get(address)).text()).not.toMatch(/"?accepted(Html)?"?:/);
	await open(page, address);
	await page.getByRole('button', { name: 'Show answers' }).click();
	const lines = page.getByTestId('answer-key').getByRole('listitem');
	await expect(lines).toHaveCount(25);
	const third = (await lines.nth(2).innerText()).replace(/^3\s*/, '');
	await page.getByRole('button', { name: 'Leave out 2012 AMC 8 Problem 2', exact: true }).click();
	await expect(lines).toHaveCount(24);
	expect((await lines.nth(1).innerText()).replace(/^2\s*/, '')).toBe(third);

	// the sheet for the class is the same without them
	await page.getByRole('link', { name: 'Hide answers' }).click();
	await expect(lines).toHaveCount(0);
	await expect(onSheet(page)).toHaveCount(24);
	await expect(page).toHaveURL(address);
});

test('a sheet fits a phone, and has one address', async ({ page, request }) => {
	await page.setViewportSize(PHONE);
	await open(page, '/print?q=triangle');
	await expectNoSidewaysScroll(page);
	const response = await request.get('/print?sort=&q=triangle', { maxRedirects: 0 });
	expect(response.headers().location).toBe('/print?q=triangle');
});

// was: "Read in French" and the way to the page of rights came out of the printer
test('a problem is printed with its credit and without ways to other pages', async ({ page }) => {
	await open(page, '/problem/amc8-2012-3');
	const credit = page.getByTestId('attribution');
	await expect(credit).toContainText('Rights and corrections');
	await page.emulateMedia({ media: 'print' });
	await expect(credit).toBeVisible();
	const title = await page.getByRole('heading', { level: 1 }).boundingBox();
	expect(title!.y).toBeGreaterThanOrEqual(0);
	await expect(credit.getByRole('link', { name: 'Rights and corrections' })).toBeHidden();
	await expect(page.locator('main').getByRole('button').filter({ visible: true })).toHaveCount(0);
});

// was: the form, the filters and the buttons to other pages came out of the printer
test('a list of results is printed without what works it', async ({ page }) => {
	await open(page, LIST);
	await page.emulateMedia({ media: 'print' });
	await expect(page.getByTestId('result').first()).toBeVisible();
	for (const hidden of [
		page.getByTestId('filters'),
		page.getByTestId('preview'),
		page.getByTestId('next-page')
	]) {
		await expect(hidden).toBeHidden();
	}
});

test.describe('a sheet without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('has the answers of its own problems', async ({ page }) => {
		await page.goto(LIST.replace('/search', '/print'));
		await page.getByRole('button', { name: 'Show answers' }).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('AMC 8, 2012');
		await expect(onSheet(page)).toHaveCount(25);
		await expect(page.getByTestId('answer-key').getByRole('listitem')).toHaveCount(25);
	});
});
