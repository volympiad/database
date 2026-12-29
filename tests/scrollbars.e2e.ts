/** The scroll bar that lies over the page, in place of the browser's: `src/lib/scrollbar/`. */
import { expect, open, test } from './support.ts';
import {
	proveBarArrives,
	proveBoxBar,
	proveNativeBarStays,
	proveNothingJumps,
	provePageBar
} from './scrollbar-checks.ts';

const PAPER = '/contest/amc10-2018-a';
const LIST = '/search?competition=amc8&from=2010&to=2010&sort=oldest';

for (const [width, height] of [
	[1366, 768],
	[1920, 1080]
] as const) {
	test(`at ${width} px the bar shows the place in the page, and moves it`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		await open(page, '/print?q=triangle');
		await provePageBar(page);
	});
}

test('what scrolls inside a page has the same bar', async ({ page }) => {
	await page.setViewportSize({ width: 1366, height: 500 });
	await open(page, PAPER);
	const index = page.getByTestId('paper-index').locator('> div');
	await proveBoxBar(page, index, 'y');

	await open(page, LIST);
	await proveBoxBar(page, page.getByTestId('preview'), 'y');
	await proveBarArrives(page, page.getByTestId('preview'));

	// one long logarithm, wider than the window
	await page.setViewportSize({ width: 375, height: 812 });
	await open(page, '/problem/amc12-2010-a-24');
	await proveBoxBar(page, page.locator('.vo-statement'), 'x');
});

/** A formula in the middle of a paper, wider than a window of this width, with figures above it. */
const NARROW = { width: 520, height: 700 };
const FORMULA = '[id="amc10-2018-a-18"] .katex-display';

// was: the bar of a wide formula lay on its indices
test('the bar of a formula lies below it', async ({ page }) => {
	await page.setViewportSize(NARROW);
	await open(page, PAPER);
	const { lowest, bar } = await page.locator(FORMULA).evaluate(async (element) => {
		// a box that was scrolled tells so with the next frame, and has its bar then
		const told = async () => {
			for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
		};
		element.scrollIntoView({ block: 'center' });
		await told();
		element.scrollLeft = 20;
		await told();
		const text = document.createRange();
		text.selectNodeContents(element.querySelector('.katex-html')!);
		return {
			lowest: Math.max(...[...text.getClientRects()].map(({ bottom }) => bottom)),
			bar: document.querySelector('.vo-scrollbar[data-axis="x"] > div')!.getBoundingClientRect().top
		};
	});
	// both stand between the pixels, wherever the page put them
	expect(lowest - bar).toBeLessThan(1);
});

// was: a figure further up that got its true height took the bar away, also from under a hand that dragged it
test('a bar stays when the page only makes room for something above it', async ({ page }) => {
	await page.setViewportSize(NARROW);
	await open(page, PAPER);
	const formula = page.locator(FORMULA);
	await formula.evaluate((element) => element.scrollIntoView({ block: 'center' }));
	const { left, bottom } = await formula.evaluate((element) => element.getBoundingClientRect());
	await page.mouse.move(left + 20, bottom - 5);
	const bar = page.locator('.vo-scrollbar[data-axis="x"]');
	await expect(bar).toHaveAttribute('data-near');
	const moved = await formula.evaluate(async (element) => {
		const before = { page: scrollY, box: element.getBoundingClientRect().top };
		const room = document.createElement('div');
		room.style.height = '40px';
		document.querySelector('main')!.prepend(room);
		for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
		return { page: scrollY - before.page, box: element.getBoundingClientRect().top - before.box };
	});
	expect(moved.page, 'the browser scrolls').toBeCloseTo(40, -0.5);
	expect(moved.box, 'and the formula stays').toBeCloseTo(0, -0.5);
	await expect(bar).toHaveAttribute('data-near');
	await page.mouse.wheel(0, 100);
	await expect(bar, 'it goes when the formula does').toHaveCount(0);
});

test('behind an open menu the page has no bar, as it cannot be scrolled', async ({ page }) => {
	await page.setViewportSize({ width: 700, height: 500 });
	await open(page, PAPER);
	const near = page.locator('.vo-scrollbar[data-near]');
	await page.mouse.move(695, 300);
	await expect(near).toHaveCount(1);
	await page.getByRole('button', { name: 'Toggle menu' }).click();
	await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
	await expect(page.locator('.vo-scrollbar')).toHaveCount(0);
	await page.mouse.move(695, 300);
	await page.mouse.move(690, 300);
	await expect(near).toHaveCount(0);
});

test('links into a page and the way back lead to the same place as ever', async ({ page }) => {
	await page.setViewportSize({ width: 1366, height: 768 });
	await open(page, PAPER);
	const top = () => page.evaluate(() => scrollY);
	await page.locator('a[href="#amc10-2018-a-12"]').filter({ visible: true }).click();
	await expect(page.locator('[id="amc10-2018-a-12"]')).toBeInViewport();
	const place = await top();
	expect(place).toBeGreaterThan(1000);
	await page.getByRole('contentinfo').getByRole('link', { name: 'Rights' }).click();
	await expect(page).toHaveURL('/rights');
	await page.goBack();
	await expect.poll(top).toBeGreaterThan(1000);
});

test('nothing moves when the script starts', async ({ page }) => {
	await page.setViewportSize({ width: 1366, height: 768 });
	await proveNothingJumps(page, PAPER);
});

test('without scripts and with forced colors the bar of the browser stays', async ({ page }) => {
	await page.setViewportSize({ width: 1366, height: 768 });
	await open(page, PAPER);
	await proveNativeBarStays(page, PAPER);
});
