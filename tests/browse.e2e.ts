/** Browsing: contests, their years, and the problems of one. */
import { cardTitles, expect, open, test } from './support.ts';

test.describe('browse', () => {
	test('from all contests down to a problem', async ({ page }) => {
		await open(page, '/competitions');
		// was: 41,000 px of contests, a screen of organizers before the first well-known one
		const popular = page.getByTestId('well-known').getByRole('link', { name: /^AIME [\d,]+/ });
		await expect(popular).toBeInViewport();
		const country = page.getByTestId('country').filter({ hasText: 'United States' });
		await country.locator('summary').click();
		await country
			.getByRole('link', { name: 'American Invitational Mathematics Examination' })
			.click();
		await expect(page).toHaveURL('/competition/aime');
		await expect(page.getByTestId('facts')).toContainText(/^\d{4}–\d{4} · \D+$/);
		// was: in the facts and on the button
		await expect(page.getByRole('main').getByText(/[\d,]+ problems/)).toHaveText(
			/^\s*All [\d,]+ problems\s*$/
		);

		// was: a year on a line of its own, over four screens; now all of them on one
		const years = page.getByTestId('years');
		await expect(years.getByRole('link', { name: '2000 AIME I', exact: true })).toBeInViewport();
		await expect(years.getByRole('link', { name: '2024 AIME I', exact: true })).toBeInViewport();
		await years.getByRole('link', { name: '2020 AIME II', exact: true }).click();
		await expect(page).toHaveURL('/contest/aime-2020-ii');

		await expect(page.getByRole('heading', { level: 1 })).toHaveText('2020 AIME II');
		await expect(page.getByTestId('facts').first()).toHaveText(/^15 problems/);
		const titles = await cardTitles(page);
		expect(titles).toHaveLength(15);
		expect(titles).toEqual(
			Array.from({ length: 15 }, (_, index) => `2020 AIME II Problem ${index + 1}`)
		);
		await page.getByRole('link', { name: '2020 AIME II Problem 7', exact: true }).click();
		await expect(page).toHaveURL('/problem/aime-2020-ii-7');
	});

	test('the list of contests is narrowed by typing', async ({ page }) => {
		await open(page, '/competitions');
		const field = page.getByLabel('Find a contest');
		const found = page.getByTestId('competitions').getByRole('listitem');
		await field.fill('amc12');
		await expect(page.getByTestId('competition-count')).toHaveText('1 contest');
		await expect(found).toContainText('American Mathematics Competition 12');
		await field.fill('no such contest');
		await expect(page.getByTestId('no-competitions')).toBeVisible();
		await page
			.getByTestId('no-competitions')
			.getByRole('link', { name: 'Search problems' })
			.click();
		await expect(page).toHaveURL('/search?q=no+such+contest');
	});

	test('a paper lists shared problems under its own numbering', async ({ page }) => {
		await open(page, '/contest/amc12-2016-a');
		const titles = await cardTitles(page);
		expect(titles).toHaveLength(25);
		expect(titles[7]).toBe('2016 AMC 12A Problem 8');
		await expect(page.getByTestId('problem-card').nth(7).getByRole('link')).toHaveAttribute(
			'href',
			'/problem/amc12-2016-a-8'
		);
	});

	test('the home page leads to a search', async ({ page }) => {
		await open(page, '/');
		await expect(page.getByTestId('size')).toHaveText(
			/^\s*[\d,]+ problems from \d+ math contests\s*$/
		);
		await page.getByLabel('Search for').fill('triangle');
		await page.getByRole('button', { name: 'Search' }).click();
		await expect(page).toHaveURL('/search?q=triangle');

		await open(page, '/');
		await page.getByRole('link', { name: 'cyclic quadrilateral' }).click();
		await expect(page).toHaveURL('/search?q=cyclic+quadrilateral');
		await expect(page.getByTestId('result').first()).toBeVisible();
	});

	// was: with the subject of each, which is a hint
	test('the home page shows four problems, and tells nothing of their topics', async ({ page }) => {
		await open(page, '/');
		const cards = page.getByTestId('featured').getByTestId('problem-card');
		await expect(cards.locator('.vo-statement').filter({ visible: true })).toHaveCount(4);
		await expect(cards.locator('[data-subject]')).toHaveCount(0);
	});

	// was: four problems took the first two screens, and what one can browse stood below them
	test('the home page has what one can browse first, then one row of problems', async ({
		page
	}) => {
		await open(page, '/');
		await expect(page.locator('main h2')).toHaveText(['Topics', 'Contests', 'Today’s problems']);
		const tops = await page
			.getByTestId('featured')
			.getByRole('listitem')
			.evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().top));
		expect(new Set(tops).size).toBe(1);
	});

	// was: the hint cut short in the field, and "Combinatorics" beyond the line above it
	for (const width of [320, 360]) {
		test(`the words of the home page fit a phone of ${width} px`, async ({ page }) => {
			await page.setViewportSize({ width, height: 640 });
			await open(page, '/');
			const room = await page
				.getByRole('main')
				.getByLabel('Search for')
				.evaluate((field) => {
					const input = field as HTMLInputElement;
					const pen = document.createElement('canvas').getContext('2d')!;
					pen.font = getComputedStyle(input, '::placeholder').font;
					const { paddingLeft, paddingRight, borderLeftWidth } = getComputedStyle(input);
					const edges = [paddingLeft, paddingRight, borderLeftWidth].map(parseFloat);
					const inside = edges.reduce((width, edge) => width - edge, input.offsetWidth);
					return inside - pen.measureText(input.placeholder).width;
				});
			expect(room).toBeGreaterThanOrEqual(0);
			const beyond = await page
				.getByTestId('topics')
				.locator(':scope > li')
				.evaluateAll((columns) => columns.map((li) => li.scrollWidth - li.clientWidth));
			expect(beyond).toEqual([0, 0, 0, 0]);
		});
	}

	test('a paper leads to the papers around it, of its year and of its name', async ({ page }) => {
		await open(page, '/contest/aime-2020-ii');
		// the first of its year is the one before it, to which the buttons lead
		const others = page.getByTestId('other-papers');
		await expect(others).toHaveText(/^\s*Other years:\s+2019\s*, 2021\s*$/);
		await others.getByRole('link', { name: '2021 AIME II' }).click();
		await expect(page).toHaveURL('/contest/aime-2021-ii');
		for (const name of ['Other years', 'Other years, after the problems']) {
			const steps = page.getByRole('navigation', { name, exact: true }).getByRole('link');
			await expect(steps).toHaveText([/^\s*2021 I\s*$/, /^\s*2022 I\s*$/]);
		}
	});

	test('all answers of a paper are in one place, once they are asked for', async ({
		page,
		request
	}) => {
		const html = await (await request.get('/contest/aime-2020-ii')).text();
		expect(html).not.toContain('answer-key');
		expect(html).not.toMatch(/"?accepted(Html)?"?:/);

		await open(page, '/contest/aime-2020-ii');
		const key = page.getByTestId('answer-key');
		await expect(key).toHaveCount(0);
		await page.getByRole('button', { name: 'Show answers' }).click();
		await expect(key).toBeFocused();
		await expect(key.getByRole('listitem')).toHaveCount(15);
		await expect(key.getByRole('listitem').first()).toHaveText(/^\s*1\s+\d+\s*$/);
		await expect(page.getByRole('button', { name: 'Show answers' })).toHaveCount(0);

		// a sheet of its own at the end, which a teacher keeps back
		await page.emulateMedia({ media: 'print' });
		await expect(key).toBeHidden();
		await expect(page.getByTestId('printed-key')).toBeVisible();
		await expect(page.getByTestId('printed-key')).toHaveCSS('break-before', 'page');
		await page.emulateMedia({ media: 'screen' });

		// was: only a reload took them away
		await page.getByRole('link', { name: 'Hide answers' }).click();
		await expect(key).toHaveCount(0);
		await expect(page.getByTestId('printed-key')).toHaveCount(0);
		await expect(page).toHaveURL('/contest/aime-2020-ii');
		await expect(page.getByRole('button', { name: 'Show answers' })).toBeEnabled();
	});

	test('a whole paper is copied as LaTeX', async ({ page, context }) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		await open(page, '/contest/aime-2020-ii');
		await page.getByRole('button', { name: 'Copy LaTeX' }).click();
		await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
		const copied = await page.evaluate(() => navigator.clipboard.readText());
		expect(copied).toMatch(/^% 2020 AIME II, https:\/\/\S+\/contest\/aime-2020-ii\n/);
		expect(copied.match(/\\item/g)).toHaveLength(15);
	});

	test('a year has a place on the page of its contest', async ({ page }) => {
		await open(page, '/competition/amc10#year-2004');
		await expect(page.locator('#year-2004')).toBeInViewport();
		await expect(page.locator('#year-2004')).toContainText('2004');
	});

	// was: the page grew by 824 pixels under the reader
	test('a paper keeps its length while its figures load', async ({ page }) => {
		const gate = Promise.withResolvers<void>();
		await page.route(
			({ pathname }) => pathname.startsWith('/assets/'),
			async (route) => {
				await gate.promise;
				await route.continue();
			}
		);
		await open(page, '/contest/amc10-2018-a');
		const length = () => page.evaluate(() => document.documentElement.scrollHeight);
		const before = await length();
		gate.resolve();
		const loaded = await page.locator('.vo-figure img').evaluateAll((figures) =>
			Promise.all(
				(figures as HTMLImageElement[]).map(async (figure) => {
					figure.loading = 'eager';
					await figure.decode();
					return figure.naturalHeight;
				})
			)
		);
		expect(Math.min(...loaded)).toBeGreaterThan(0);
		// a figure of a size with decimals is rounded once it is there
		expect(Math.abs((await length()) - before)).toBeLessThanOrEqual(loaded.length);
	});

	test('a printed paper is its title, its problems and one credit', async ({ page }) => {
		await page.addInitScript(() => {
			window.print = () => {
				const figures = [...document.querySelectorAll<HTMLImageElement>('.vo-figure img')];
				const loaded = figures.filter((figure) => figure.complete && figure.naturalWidth > 0);
				document.title = `${loaded.length} of ${figures.length}`;
			};
		});
		await open(page, '/contest/amc10-2018-a');
		await page.getByRole('button', { name: 'Print' }).click();
		// was: a figure the reader had not come to yet left a gap on the paper
		await expect(page).toHaveTitle(/^([1-9]\d*) of \1$/);

		await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		await expect(page.locator('.vo-statement:visible')).toHaveCount(25);
		await expect(page.locator('h3:visible')).toHaveText(
			Array.from({ length: 25 }, (_, index) => `2018 AMC 10A Problem ${index + 1}`)
		);
		await expect(page.getByTestId('print-credit')).toBeVisible();
		await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
		for (const hidden of [
			page.getByRole('banner'),
			page.getByRole('contentinfo'),
			page.getByRole('navigation'),
			page.getByRole('button'),
			page.getByTestId('paper-index'),
			page.getByTestId('shared-credit'),
			page.locator('[data-subject]'),
			page.getByText(/^Difficulty/)
		]) {
			await expect(hidden.filter({ visible: true })).toHaveCount(0);
		}
	});

	// was: in a paper of a hundred problems nothing told which of them was on the screen
	test('the index of a paper marks the problem being read', async ({ page }) => {
		await open(page, '/contest/amc10-2018-a');
		const index = page.getByTestId('paper-index');
		const marked = index.locator('[aria-current]');
		await expect(marked).toHaveCount(0);
		for (const number of ['12', '3', '25']) {
			await index.getByRole('link', { name: new RegExp(`^Problem ${number} `) }).click();
			await expect(marked).toHaveAttribute('href', `#amc10-2018-a-${number}`);
			await expect(marked).toBeInViewport();
		}
	});

	// was: from "1" on, without the heading that says what the bars are
	test('the index begins with its heading again at the top of a long paper', async ({ page }) => {
		await page.setViewportSize({ width: 1366, height: 500 });
		await open(page, '/contest/amc10-2018-a');
		const index = page.getByTestId('paper-index');
		await page.keyboard.press('End');
		await expect(index.locator('[aria-current]')).toHaveAttribute('href', '#amc10-2018-a-25');
		await page.keyboard.press('Home');
		await expect(index.locator('[aria-current]')).toHaveCount(0);
		await expect(index.getByRole('heading', { name: 'Estimated difficulty' })).toBeInViewport();
	});

	// was: a shape and a color beside every problem of a paper nobody has sat yet
	test('the index of a paper shows the topics to who asks for them', async ({ page }) => {
		await open(page, '/contest/amc10-2018-a');
		const index = page.getByTestId('paper-index');
		const marks = index.getByRole('img');
		await expect(page.locator('[data-subject]').filter({ visible: true })).toHaveCount(0);
		await expect(marks).toHaveCount(0);
		await index.getByText('Show topics').click();
		await expect(marks).not.toHaveCount(0);
		await expect(index.getByTestId('legend')).toBeVisible();
		await index.getByText('Hide topics').click();
		await expect(marks).toHaveCount(0);
	});

	test('the home page leads to the contests and the topics', async ({ page }) => {
		await open(page, '/');
		await page
			.getByTestId('well-known')
			.getByRole('link', { name: /^AIME [\d,]+ problems$/ })
			.click();
		await expect(page).toHaveURL('/competition/aime');
		await open(page, '/');
		await page
			.getByTestId('topics')
			.getByRole('link', { name: /^Geometry [\d,]+ problems$/ })
			.click();
		await expect(page).toHaveURL('/search?topic=geometry');
	});
});

test.describe('browse without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the home page searches', async ({ page }) => {
		await page.goto('/');
		await page.getByLabel('Search for').fill('triangle');
		await page.getByRole('button', { name: 'Search' }).click();
		await expect(page).toHaveURL('/search?q=triangle');
	});

	test('a contest is found by submitting the form', async ({ page }) => {
		await page.goto('/competitions');
		await page.getByLabel('Find a contest').fill('invitational');
		await page.getByRole('button', { name: 'Find' }).click();
		await expect(page).toHaveURL('/competitions?q=invitational');
		await expect(page.getByLabel('Find a contest')).toHaveValue('invitational');
		await expect(page.getByTestId('competitions').getByRole('link')).toHaveText([
			'American Invitational Mathematics Examination'
		]);
	});

	test('a year beside a contest does no harm, and one that is left out is named', async ({
		page
	}) => {
		await page.goto('/competitions?q=american+math+contest+8+2019');
		await expect(page.getByTestId('competitions').getByRole('link')).toHaveText([
			'American Mathematics Competition 8'
		]);
		await page.goto('/competitions?q=mathcounts');
		await expect(page.getByTestId('no-competitions')).toHaveText(
			'MATHCOUNTS isn’t in the Database'
		);
	});

	test('the answers of a paper are shown and hidden', async ({ page }) => {
		await page.goto('/contest/aime-2020-ii');
		await page.getByRole('button', { name: 'Show answers' }).click();
		await expect(page.getByTestId('answer-key').getByRole('listitem')).toHaveCount(15);
		await page.getByRole('link', { name: 'Hide answers' }).click();
		await expect(page.getByTestId('answer-key')).toHaveCount(0);
	});
});
