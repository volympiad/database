/**
 * What the end-to-end tests share: the guarded `test` and the readings several of them take.
 *
 * Every test that imports `test` from here runs under a guard that fails it when the page logs a
 * console error, throws, has a request fail, or asks ANY other host for anything. The site
 * promises to be self-contained.
 */
import { expect, test as base, type Page, type Response } from '@playwright/test';

export { expect };

export interface Guard {
	/** Console errors matching this are expected in the current test (e.g. a deliberate 404). */
	allow(pattern: RegExp): void;
}

export const test = base.extend<{ guard: Guard }>({
	guard: [
		async ({ page, baseURL, javaScriptEnabled }, use) => {
			const origin = new URL(baseURL!).origin;
			const problems: string[] = [];
			const allowed: RegExp[] = [];
			page.on('console', (message) => {
				if (message.type() === 'error')
					problems.push(`console error: ${message.text().slice(0, 300)}`);
			});
			page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
			page.on('requestfailed', (request) => {
				// a navigation away from a page aborts its pending requests; that is not a failure
				const reason = request.failure()?.errorText;
				// with JavaScript switched off the browser refuses every script, and reports it so
				if (javaScriptEnabled === false && request.resourceType() === 'script') return;
				if (reason !== 'net::ERR_ABORTED') {
					problems.push(`request failed: ${request.url()} ${reason}`);
				}
			});
			page.on('request', (request) => {
				const url = new URL(request.url());
				if (url.protocol !== 'data:' && url.protocol !== 'blob:' && url.origin !== origin) {
					problems.push(`third-party request: ${request.url()}`);
				}
			});
			await use({ allow: (pattern) => void allowed.push(pattern) });
			expect(
				problems.filter((problem) => !allowed.some((pattern) => pattern.test(problem))),
				'console errors, failed requests and third-party requests'
			).toEqual([]);
		},
		{ auto: true }
	]
});

/** The width the statements and the shell are checked at: the narrowest phone still common. */
export const PHONE = { width: 375, height: 812 };

/** Below the width from which every filter is in view: here they are folded away, and those in effect stand below. */
export const TABLET = { width: 820, height: 1180 };

/**
 * Waits until the page answers to script. The signal is the site's own, the one a reader sees:
 * the controls that only script can work are disabled until then (`+layout.svelte`). From here on
 * a click on a link or a form changes the page in place; before, it loads a new document, and
 * reading the page right after the address changed can find half of it.
 */
export const interactive = (page: Page) =>
	expect(page.getByRole('button', { name: 'Toggle theme' })).toBeEnabled();

/** Opens an address and waits until the page is interactive and set in its own fonts. */
export async function open(page: Page, path: string): Promise<Response | null> {
	const response = await page.goto(path);
	await interactive(page);
	await page.evaluate(() => document.fonts.ready);
	return response;
}

/**
 * Keeps the page in the state a slow device shows for seconds: drawn, and not yet listening.
 * Call it before the page is opened (with `page.goto`: `open` would wait for ever); the
 * function it returns lets the scripts through.
 */
export async function holdScripts(page: Page): Promise<() => void> {
	const gate = Promise.withResolvers<void>();
	await page.route('**/_app/immutable/**/*.js', async (route) => {
		await gate.promise;
		await route.continue();
	});
	return gate.resolve;
}

type FilterName = 'Topic' | 'Contest' | 'Difficulty' | 'Years' | 'Answer' | 'Language';

/** A filter of the search page: a menu behind a button that says its name, and after it what is chosen. */
export function filterMenu(page: Page, name: FilterName) {
	const label = page.locator('summary > span:first-child', { hasText: new RegExp(`^${name}$`) });
	const menu = page.getByTestId('filter-fields').locator('details').filter({ has: label });
	const button = menu.locator('summary');
	const boxes = name === 'Language' ? 'radio' : 'checkbox';
	return {
		button,
		boxes: menu.getByRole(boxes),
		/** What finds a value among many. */
		field: menu.getByRole('searchbox'),
		box: (title: string | RegExp) => menu.getByRole(boxes, { name: title, exact: true }),
		/** The words of a value, beside its box. */
		words: (title: string) => menu.locator('label').getByText(title, { exact: true }),
		/** Opens it unless it is open, and leaves it so. */
		async open() {
			if (!(await menu.evaluate((element) => element.hasAttribute('open')))) await button.click();
		},
		async tick(title: string) {
			await this.open();
			await this.box(title).click();
		},
		/** Types a range and sends it. */
		async type(range: { from?: string; to?: string }) {
			await this.open();
			for (const [end, value] of Object.entries(range)) {
				await menu.getByLabel(`${name} ${end}`).fill(value);
			}
			await page.keyboard.press('Enter');
		}
	};
}

/** Wide content scrolls inside a box of its own, never the page. */
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
	const [content, screen] = await page.evaluate(() => [
		document.documentElement.scrollWidth,
		document.documentElement.clientWidth
	]);
	expect(content, `${page.url()} is wider than the screen`).toBeLessThanOrEqual(screen);
}

/** Titles of the problems on the page in order: the cards of a paper, the rows of a search. */
export async function cardTitles(page: Page): Promise<string[]> {
	const titles = await page
		.locator('[data-testid="problem-card"] h3 a:visible, [data-testid="result"] h3 a:visible')
		.allTextContents();
	return titles.map((title) => title.replace(/\s+/g, ' ').trim());
}

/** Text of the statement as a reader sees it: without the MathML copy KaTeX keeps for screen readers. */
export const renderedText = (page: Page) =>
	page.locator('.vo-statement').evaluate((element) => {
		const copy = element.cloneNode(true) as HTMLElement;
		for (const hidden of copy.querySelectorAll('.katex-mathml')) hidden.remove();
		return copy.textContent ?? '';
	});

/** Pixels of every statement on the page that are hidden to the right, with the card's title. */
export const hiddenWidths = (page: Page) =>
	page.locator('.vo-statement').evaluateAll((statements) =>
		statements.map((statement) => ({
			title:
				statement
					.closest('[data-testid="problem-card"]')
					?.querySelector('h3')
					?.textContent?.trim() ?? document.title,
			hidden: statement.scrollWidth - statement.clientWidth
		}))
	);

/** Where the answer labels "(A)".."(E)" of the first statement sit on the screen. */
export const optionLabels = (page: Page) =>
	page
		.locator('.vo-statement')
		.first()
		.evaluate((statement) => {
			const found: { label: string; left: number; right: number }[] = [];
			const walker = document.createTreeWalker(statement, NodeFilter.SHOW_TEXT);
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				const text = node.textContent ?? '';
				const parent = node.parentElement!;
				if (!/^\([A-E]\)\s*$/.test(text) || parent.closest('.katex-mathml')) continue;
				const box = parent.getBoundingClientRect();
				found.push({ label: text.trim(), left: box.left, right: box.right });
			}
			return found;
		});
