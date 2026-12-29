/** What every page stands in: header, content and footer begin and end at the same places everywhere. */
import type { Page } from '@playwright/test';
import { expect, filterMenu, open, test } from './support.ts';

const LIST = '/search?competition=amc8&from=2010&to=2010&sort=oldest';
const PAGES = [
	'/',
	'/search',
	LIST,
	`${LIST}&problem=amc8-2010-3`,
	'/search?q=nothing+has+this+name',
	'/competitions',
	'/competitions?q=no+such+contest',
	'/competition/amc8',
	'/contest/amc10-2018-a',
	'/problem/amc10-2018-a-8',
	LIST.replace('/search', '/print'),
	'/about',
	'/contribute',
	'/rights',
	'/no-such-page'
];

/** The edges of what stands in the header, the content and the footer, and where the text of the content begins. */
const frameOf = (page: Page) =>
	page.evaluate(() => {
		const edges = (part: string) => {
			const boxes = [...document.querySelectorAll(`${part} .container`)].map((box) => {
				const { left, right } = box.getBoundingClientRect();
				const { paddingLeft, paddingRight } = getComputedStyle(box);
				return `${left + parseFloat(paddingLeft)} to ${right - parseFloat(paddingRight)}`;
			});
			return [...new Set(boxes)].join(', ');
		};
		const texts = [...document.querySelectorAll('main .container :is(h1, h2, p)')]
			.map((text) => text.getBoundingClientRect())
			// what only a screen reader finds is one pixel wide
			.filter(({ width }) => width > 1);
		return {
			header: edges('body header'),
			content: edges('main'),
			footer: edges('body footer'),
			textFrom: Math.min(...texts.map(({ left }) => left))
		};
	});
const scrolls = (page: Page) =>
	page.evaluate(
		() => document.documentElement.scrollHeight > document.documentElement.clientHeight
	);

for (const width of [820, 1366, 1920]) {
	// was: a page without a scroll bar was wider, and everything moved on the way to it
	test(`at ${width} px every page has the same edges, long or short`, async ({ page, guard }) => {
		guard.allow(/404/);
		await page.setViewportSize({ width, height: 900 });
		await open(page, PAGES[0]);
		const { header } = await frameOf(page);
		const frame = { header, content: header, footer: header, textFrom: parseFloat(header) };

		const lengths = new Set<boolean>();
		for (const path of PAGES) {
			await open(page, path);
			expect({ path, ...(await frameOf(page)) }).toEqual({ path, ...frame });
			lengths.add(await scrolls(page));
		}
		expect([...lengths].toSorted(), 'both long and short pages were seen').toEqual([false, true]);
	});
}

test('nothing moves behind an open menu', async ({ page }) => {
	await page.setViewportSize({ width: 700, height: 900 });
	await open(page, '/competitions');
	const before = await frameOf(page);
	await page.getByRole('button', { name: 'Toggle menu' }).click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
	expect(await frameOf(page)).toEqual(before);

	for (const width of [1366, 1920]) {
		await page.setViewportSize({ width, height: 768 });
		await open(page, '/search');
		const before = await frameOf(page);
		await filterMenu(page, 'Topic').open();
		expect(await frameOf(page)).toEqual(before);
	}
});

test('the problem beside the results is as wide whether it has to scroll or not', async ({
	page
}) => {
	await open(page, LIST);
	const box = page.getByTestId('preview');
	const read = () =>
		box.evaluate((element) => ({
			hasToScroll: element.scrollHeight > element.clientHeight,
			width: element.querySelector('.vo-statement')!.getBoundingClientRect().width
		}));
	await page.setViewportSize({ width: 1100, height: 1400 });
	const inFull = await read();
	await page.setViewportSize({ width: 1100, height: 400 });
	const cutOff = await read();
	expect([inFull.hasToScroll, cutOff.hasToScroll]).toEqual([false, true]);
	expect(cutOff.width).toBe(inFull.width);
});

test('an icon in the header changes its own color under the pointer, and gets no box', async ({
	page
}) => {
	await page.setViewportSize({ width: 700, height: 900 });
	await open(page, '/about');
	for (const name of ['Toggle menu', 'Toggle theme']) {
		const icon = page.getByRole('banner').getByRole('button', { name });
		const color = await icon.evaluate((element) => getComputedStyle(element).color);
		await icon.hover();
		await expect(icon).not.toHaveCSS('color', color);
		await expect(icon).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
	}
	// the focus of the keyboard is still seen
	await page.keyboard.press('Tab');
	const theme = page.getByRole('button', { name: 'Toggle theme' });
	await theme.focus();
	await expect(theme).toHaveCSS('outline', /^2px solid/);
});

test('the source code is linked in the footer, once', async ({ page }) => {
	await open(page, '/competitions');
	const ways = page.locator('a[href*="github.com"]');
	await expect(ways).toHaveText(['Source code']);
	await expect(ways).toHaveAttribute('href', 'https://github.com/volympiad/database');
	await expect(page.getByRole('contentinfo').locator(ways)).toHaveCount(1);
});
