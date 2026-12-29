/** Statements at the width of a phone: every answer option is on screen, nothing is clipped. */
import {
	expect,
	expectNoSidewaysScroll,
	hiddenWidths,
	open,
	optionLabels,
	PHONE,
	test
} from './support.ts';

// was: the answer options of a multiple choice statement ran off a phone's screen
test.describe('statements on a phone', () => {
	test.use({ viewport: PHONE });

	const OPTIONS = ['(A)', '(B)', '(C)', '(D)', '(E)'];

	for (const path of [
		'/problem/amc10-2018-a-8', // the reported case: "(E) 4" was off screen
		'/problem/amc10-2018-a-3', // the worst one measured: 357 px hidden
		'/problem/amc10-2011-b-8', // options that are whole sentences
		'/problem/amc12-2016-a-5', // sentences, with line breaks inside one formula
		'/problem/amc8-2016-15' // \mbox between label and value
	]) {
		test(`${path} shows all five options without sideways scrolling`, async ({ page }) => {
			await open(page, path);
			const labels = await optionLabels(page);
			expect(labels.map((entry) => entry.label)).toEqual(OPTIONS);
			for (const { label, left, right } of labels) {
				expect(left, `${label} starts on screen`).toBeGreaterThanOrEqual(0);
				expect(right, `${label} ends on screen`).toBeLessThanOrEqual(PHONE.width);
			}
			for (const { hidden } of await hiddenWidths(page)) expect(hidden).toBeLessThanOrEqual(1);
			await expectNoSidewaysScroll(page);
		});
	}

	// 159 of 173 multiple choice statements were clipped on a sample of eight papers
	for (const paper of [
		'amc10-2018-a',
		'amc12-2016-a',
		'amc8-2016',
		'amc10-2011-b',
		'amc12-2015-a',
		'amc8-2000',
		'amc10-2007-b',
		'amc12-2003-a'
	]) {
		test(`no statement of ${paper} is clipped`, async ({ page }) => {
			await open(page, `/contest/${paper}`);
			const widths = await hiddenWidths(page);
			expect(widths.length).toBeGreaterThanOrEqual(20);
			expect(widths.filter((entry) => entry.hidden > 1)).toEqual([]);
			await expectNoSidewaysScroll(page);
		});
	}

	test('a formula that cannot wrap scrolls, and the statement shows that it does', async ({
		page
	}) => {
		// one long logarithm, wider than the screen
		await open(page, '/problem/amc12-2010-a-24');
		const statement = page.locator('.vo-statement');
		const hidden = await statement.evaluate((element) => element.scrollWidth - element.clientWidth);
		expect(hidden).toBeGreaterThan(1);
		// its options still wrap
		expect((await optionLabels(page)).map((entry) => entry.label)).toEqual(OPTIONS);
		// the cue: edge shadows that scroll away with the content (background-attachment: local)
		await expect(statement).toHaveCSS('overflow-x', 'auto');
		await expect(statement).toHaveCSS('background-image', /radial-gradient.*radial-gradient/);
		await expect(statement).toHaveCSS('background-attachment', 'local, local, scroll, scroll');
		// and everything can be reached
		const reached = await statement.evaluate((element) => {
			element.scrollLeft = element.scrollWidth;
			return element.scrollLeft;
		});
		expect(reached).toBeGreaterThanOrEqual(hidden - 1);
		// the page itself never scrolls sideways
		await expectNoSidewaysScroll(page);
	});

	// was: the beginning of the formula lay outside a box that could not be scrolled to it
	test('a wide formula in a text from right to left begins on the screen', async ({ page }) => {
		await open(page, '/problem/amc12-2010-a-24');
		const [start, reached] = await page.locator('.vo-statement').evaluate((statement) => {
			const formula = statement.querySelector('.katex')!;
			const display = document.createElement('span');
			display.className = 'katex-display';
			display.append(...Array.from({ length: 8 }, () => formula.cloneNode(true)));
			statement.setAttribute('dir', 'rtl');
			statement.replaceChildren(display);
			const first = display.firstElementChild!.getBoundingClientRect().left;
			display.scrollLeft = display.scrollWidth;
			return [first - display.getBoundingClientRect().left, display.scrollLeft];
		});
		expect(start).toBeGreaterThanOrEqual(0);
		expect(reached).toBeGreaterThan(0);
	});

	// was: an empty row above every table that Markdown had to give a head
	test('a head of a table is there only when it says something', async ({ page }) => {
		await open(page, '/problem/amc10-2006-a-13');
		await page.locator('.vo-statement').evaluate((statement) => {
			for (const word of ['', 'Cost']) {
				statement.insertAdjacentHTML(
					'beforeend',
					`<table><thead><tr><th></th><th>${word}</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>`
				);
			}
		});
		const heads = page.locator('.vo-statement thead');
		await expect(heads.nth(0)).toBeHidden();
		await expect(heads.nth(1)).toBeVisible();
	});

	// was: the three buttons under a problem were 1 px wider than the screen
	test('the navigation under a problem fits the screen', async ({ page }) => {
		await open(page, '/problem/amc10-2006-a-13');
		await expectNoSidewaysScroll(page);
	});

	// was: one of 90 letters pushed its page 1,280 px past the screen; the fixture has short names only
	for (const [path, links] of [
		['/contest/amc10-2018-a', 'nav[aria-label^="Other years"] a, [data-testid="other-papers"] a'],
		['/competition/amc10', '[data-testid="years"] a']
	]) {
		test(`a long name of a paper wraps on ${path}`, async ({ page }) => {
			await open(page, path);
			const names = page.locator(links);
			await expect(names.first()).toBeVisible();
			await names.evaluateAll((found) => {
				for (const link of found) {
					link.append(' School (city) competition Secondary schools, variant B Grade 2');
				}
			});
			await expectNoSidewaysScroll(page);
		});
	}
});
