/** Search: the form, its address, and the pages of a result. */
import { encodeCursor } from '../src/lib/server/backends/keyset.ts';
import type { Page } from '@playwright/test';
import {
	cardTitles,
	expect,
	filterMenu,
	holdScripts,
	interactive,
	open,
	PHONE,
	TABLET,
	test
} from './support.ts';

/** The links that each take one filter away; on a wide screen the form shows them all. */
const activeFilters = (page: Page) =>
	page.getByRole('list', { name: 'Active filters' }).getByRole('link', { name: /^Remove/ });

test.describe('search', () => {
	test('searching puts the query in the URL and narrows the results', async ({ page }) => {
		await open(page, '/search');
		const all = await page.getByTestId('result-count').innerText();
		expect(all).toMatch(/^[\d,]+ problems$/);
		await expect(page.getByTestId('result')).toHaveCount(20);

		await page.getByLabel('Search for').fill('triangle');
		await page.getByRole('button', { name: 'Search' }).click();
		await expect(page).toHaveURL('/search?q=triangle');
		await expect(page.getByTestId('result-count')).toHaveText(/^[\d,]+ problems\s*$/);
		expect(await page.getByTestId('result-count').innerText()).not.toBe(all);
		// the list began with well-known contests; a text query switches it to best match by default
		await expect(page.getByLabel('Sort').locator('option:checked')).toHaveText('Best match');
		await expect(page.getByTestId('result').first()).toContainText(/triangle/i);
	});

	// was: words of a name were looked for one by one, and most ways to write one found nothing
	test('finds a problem by the way people name it', async ({ page }) => {
		await open(page, '/search?q=2018+AMC+10A+Problem+8');
		await expect(page.getByTestId('result').first()).toContainText('2018 AMC 10A Problem 8');
		await open(page, '/search?q=2018+AMC+10A');
		expect((await cardTitles(page)).slice(0, 3)).toEqual([
			'2018 AMC 10A Problem 1',
			'2018 AMC 10A Problem 2',
			'2018 AMC 10A Problem 3'
		]);
	});

	// was: the options of the filters, most of the page's data, came again with every search
	test('sends the options of the filters once', async ({ page }) => {
		await open(page, '/search');
		const data = page.waitForResponse((response) => response.url().includes('__data.json'));
		await page.getByLabel('Search for').fill('triangle');
		await page.getByRole('button', { name: 'Search' }).click();
		expect(await (await data).text()).not.toContain('"facets"');
	});

	test('every filter is reflected in the URL and restored from it', async ({ page }) => {
		await open(page, '/search');
		await page.getByLabel('Search for').fill('circle');
		// a filter submits the form, with what has been typed into it
		await filterMenu(page, 'Contest').tick('AMC 10');
		await expect(page).toHaveURL('/search?q=circle&competition=amc10');
		await filterMenu(page, 'Topic').tick('Geometry');
		await expect(page).toHaveURL(/&topic=geometry$/);
		await filterMenu(page, 'Years').type({ from: '2010', to: '2015' });
		await expect(page).toHaveURL(/&from=2010&to=2015&topic=geometry$/);
		await filterMenu(page, 'Answer').tick('Multiple choice');
		await expect(page).toHaveURL(/&answer=multiple-choice$/);
		await filterMenu(page, 'Language').tick('English');
		await expect(page).toHaveURL(/&lang=en$/);
		await filterMenu(page, 'Difficulty').type({ from: '1.5', to: '4' });
		await expect(page).toHaveURL(
			'/search?q=circle&competition=amc10&from=2010&to=2015&topic=geometry&dmin=1.5&dmax=4&answer=multiple-choice&lang=en'
		);
		await page.setViewportSize(TABLET);
		await expect(activeFilters(page)).toHaveCount(7);
		await page.setViewportSize({ width: 1280, height: 800 });
		const titles = await cardTitles(page);
		expect(titles.length).toBeGreaterThan(0);
		for (const title of titles) expect(title).toMatch(/^201[0-5] AMC 10[AB] /);

		// choosing a sort submits the form
		await page.getByLabel('Sort').selectOption('hardest');
		await expect(page).toHaveURL(/&lang=en&sort=hardest$/);

		// a fresh load of that URL shows the same state
		await page.reload();
		await interactive(page);
		await expect(page.getByLabel('Search for')).toHaveValue('circle');
		for (const [name, chosen] of [
			['Topic', 'Geometry'],
			['Contest', 'AMC 10'],
			['Difficulty', 'Difficulty 1.5–4'],
			['Years', '2010–2015'],
			['Answer', 'Multiple choice'],
			['Language', 'English']
		] as const) {
			await expect(filterMenu(page, name).button).toHaveText(`${name} ${chosen}`.trim());
		}
		await expect(page.getByLabel('Sort')).toHaveValue('hardest');

		await page.getByRole('link', { name: 'Clear all' }).click();
		await expect(page).toHaveURL('/search');
		await expect(page.getByLabel('Search for')).toHaveValue('');
		await expect(filterMenu(page, 'Contest').button).toHaveText('Contest');
		await expect(filterMenu(page, 'Topic').button).toHaveText('Topic');
	});

	// was: a range could be typed only, and one had to know that an AIME goes from 3 to 7
	test('a range is one of a few that are ready, and its cross takes it back', async ({ page }) => {
		await open(page, '/search?q=circle');
		await filterMenu(page, 'Difficulty').open();
		await page.getByRole('link', { name: /^AIME\s+3–7$/ }).click();
		await expect(page).toHaveURL('/search?q=circle&dmin=3&dmax=7');
		await filterMenu(page, 'Years').open();
		await page.getByRole('link', { name: '2010s' }).click();
		await expect(page).toHaveURL('/search?q=circle&from=2010&to=2019&dmin=3&dmax=7');
		await page.keyboard.press('Escape');
		await page.getByRole('link', { name: 'Clear difficulty' }).click();
		await expect(page).toHaveURL('/search?q=circle&from=2010&to=2019');
		await expect(filterMenu(page, 'Difficulty').button).toBeFocused();
		await expect(filterMenu(page, 'Difficulty').button).toHaveText('Difficulty');
	});

	test('the order is kept while nothing is found', async ({ page }) => {
		await open(page, '/search?q=zzzzqqqqxxxx&sort=oldest');
		await expect(page.getByLabel('Sort')).toHaveCount(0);
		await page.getByLabel('Search for').fill('circle');
		await page.getByLabel('Search for').press('Enter');
		await expect(page).toHaveURL('/search?q=circle&sort=oldest');
		await expect(page.getByLabel('Sort')).toHaveValue('oldest');
	});

	// was: every new search dropped the focus to the top of the page
	test('a control keeps the focus through the search it starts', async ({ page }) => {
		await open(page, '/search');
		const geometry = filterMenu(page, 'Topic').box('Geometry');
		await filterMenu(page, 'Topic').open();
		await geometry.focus();
		await page.keyboard.press('Space');
		await expect(page).toHaveURL('/search?topic=geometry');
		await expect(geometry).toBeFocused();
		const integer = filterMenu(page, 'Answer').box('Integer');
		await filterMenu(page, 'Answer').open();
		await integer.focus();
		await page.keyboard.press('Space');
		await expect(page).toHaveURL('/search?topic=geometry&answer=integer');
		await expect(integer).toBeFocused();
		await page.keyboard.press('Escape');
		await page.getByRole('button', { name: 'Search' }).press('Enter');
		await expect(page.getByRole('button', { name: 'Search' })).toBeFocused();
	});

	test('the form follows the address, over what was chosen in it', async ({ page }) => {
		await open(page, '/search?from=2010');
		const contests = filterMenu(page, 'Contest');
		const years = filterMenu(page, 'Years');
		await years.type({ from: '1990' });
		await expect(page).toHaveURL('/search?from=1990');
		await contests.tick('AIME');
		await expect(page).toHaveURL('/search?competition=aime&from=1990');
		await years.type({ from: '1995' });
		await expect(page).toHaveURL('/search?competition=aime&from=1995');
		await contests.tick('AMC 8');
		await expect(page).toHaveURL('/search?competition=aime&competition=amc8&from=1995');
		await expect(contests.button).toHaveText('Contest AIME, AMC 8');
		await page.goBack();
		await expect(page).toHaveURL('/search?competition=aime&from=1995');
		await page.goBack();
		await expect(page).toHaveURL('/search?competition=aime&from=1990');
		await expect(contests.button).toHaveText('Contest AIME');
		await expect(years.button).toHaveText('Years From 1990');

		// the open list lies over it
		await page.keyboard.press('Escape');
		await page.getByRole('link', { name: 'Clear all' }).click();
		await expect(page).toHaveURL('/search');
		await expect(contests.button).toHaveText('Contest');
		await expect(years.button).toHaveText('Years');
	});

	test('a number acts when it is finished, and does not disturb the next', async ({ page }) => {
		await open(page, '/search?competition=amc10');
		const from = page.getByLabel('Years from');
		await filterMenu(page, 'Years').open();
		await from.fill('2010');
		await from.press('Tab');
		await page.keyboard.type('20');
		await expect(page).toHaveURL('/search?competition=amc10&from=2010');
		await expect(page.getByLabel('Years to')).toHaveValue('20');
		await page.keyboard.type('12');
		await page.keyboard.press('Tab');
		await expect(page).toHaveURL('/search?competition=amc10&from=2010&to=2012');
	});

	test('a filter is taken away on its own', async ({ page }) => {
		await page.setViewportSize(TABLET);
		await open(page, '/search?q=circle&competition=aime&from=2010&to=2015');
		await page.getByRole('link', { name: 'Remove Years 2010–2015' }).click();
		await expect(page).toHaveURL('/search?q=circle&competition=aime');
		await expect(activeFilters(page)).toHaveText(['Remove “circle”', 'Remove AIME']);
		await page.getByRole('link', { name: 'Remove AIME' }).click();
		await expect(page).toHaveURL('/search?q=circle');
		await expect(filterMenu(page, 'Contest').button).toHaveText('Contest');
	});

	// was: the filters filled a phone's first screen, and the results began below it
	test('on a phone the results are in sight and the other filters fold out', async ({ page }) => {
		await page.setViewportSize(PHONE);
		await open(page, '/search?q=circle&from=2010&topic=geometry');
		await expect(page.getByTestId('result').first()).toBeInViewport();
		await expect(page.getByRole('link', { name: 'Print', exact: true })).toBeVisible();
		const years = filterMenu(page, 'Years');
		await expect(years.button).toBeHidden();
		await expect(activeFilters(page)).toHaveCount(3);
		const filters = page.getByRole('checkbox', { name: 'Filters (2)' });
		await filters.focus();
		await page.keyboard.press('Space');
		await expect(years.button).toHaveText('Years From 2010');
		// the menus say it
		await expect(activeFilters(page)).toHaveCount(0);
		await years.type({ to: '2012' });
		await expect(page).toHaveURL('/search?q=circle&from=2010&to=2012&topic=geometry');
	});

	test('on a phone the filters stay open until the problems are asked for', async ({ page }) => {
		await page.setViewportSize(PHONE);
		await open(page, '/search');
		await page.getByText('Filters', { exact: true }).click();
		await filterMenu(page, 'Topic').tick('Geometry');
		await expect(page).toHaveURL('/search?topic=geometry');
		await page.keyboard.press('Escape');
		await filterMenu(page, 'Contest').tick('AMC 10');
		await expect(page).toHaveURL('/search?competition=amc10&topic=geometry');
		await page.keyboard.press('Escape');
		await expect(filterMenu(page, 'Years').button).toBeVisible();
		await page.getByRole('button', { name: /^Show [\d,]+ problems$/ }).click();
		await expect(filterMenu(page, 'Years').button).toBeHidden();
		await expect(page.getByRole('checkbox', { name: 'Filters (2)' })).toBeFocused();
		await expect(page).toHaveURL('/search?competition=amc10&topic=geometry');
	});

	test('paginates with a cursor, forwards and back', async ({ page }) => {
		await open(page, '/search?competition=aime');
		await expect(page.getByTestId('prev-page')).toBeDisabled();
		const first = await cardTitles(page);
		expect(first).toHaveLength(20);

		await page.getByTestId('next-page').click();
		await expect(page).toHaveURL(/\/search\?competition=aime&cursor=[\w-]+$/);
		await expect(page.getByTestId('result').first()).not.toContainText(first[0]);
		await expect(page.getByTestId('result-count')).toHaveText(/^21–40 of [\d,]+ problems/);
		const second = await cardTitles(page);
		expect(second).toHaveLength(20);
		expect(second.filter((title) => first.includes(title))).toEqual([]);

		await page.getByTestId('next-page').click();
		await expect(page.getByTestId('result').first()).not.toContainText(second[0]);
		const third = await cardTitles(page);
		expect(third.filter((title) => [...first, ...second].includes(title))).toEqual([]);

		await page.getByTestId('prev-page').click();
		await expect(page.getByTestId('result').first()).toContainText(second[0]);
		expect(await cardTitles(page)).toEqual(second);

		// from here the button before the page leads to the first one
		await expect(page.getByRole('link', { name: 'First page' })).toHaveCount(0);

		await page.getByTestId('next-page').click();
		await page.getByRole('link', { name: 'First page' }).click();
		await expect(page).toHaveURL('/search?competition=aime');
		expect(await cardTitles(page)).toEqual(first);
	});

	test('the last page has no next page', async ({ page }) => {
		await open(page, '/search?competition=aime&from=2024&to=2024');
		await expect(page.getByTestId('result-count')).toContainText('30 problems');
		await page.getByTestId('next-page').click();
		await expect(page.getByTestId('result')).toHaveCount(10);
		await expect(page.getByTestId('result-count')).toHaveText(/^21–30 of 30 problems/);
		await expect(page.getByTestId('next-page')).toBeDisabled();
	});

	// was: two buttons that lead nowhere below a list of three
	test('a list of one page has no buttons to others', async ({ page }) => {
		await open(page, '/search?competition=aime&from=2024&to=2024&q=triangle');
		await expect(page.getByTestId('result').first()).toBeVisible();
		await expect(page.getByRole('navigation', { name: 'Pages' })).toHaveCount(0);
	});

	test('says so when nothing matches', async ({ page }) => {
		await open(page, '/search?q=zzzzqqqqxxxx');
		const none = page.getByTestId('no-results');
		await expect(none).toContainText('No problems found');
		await expect(page.getByTestId('result-count')).toContainText('0 problems');
		// was: "Try fewer words." to a single one
		await expect(none).not.toContainText('Try');
		// was: "or remove a filter", also where there was none
		await open(page, '/search?q=zzzzqqqq+xxxxyyyy');
		await expect(none).toContainText('Try fewer words.');
		await open(page, '/search?q=zzzzqqqq+xxxxyyyy&competition=aime');
		await expect(none).toContainText('Try fewer words, or remove a filter.');
		await open(page, '/search?competition=aime&topic=geometry&to=1950');
		await expect(none).toContainText('Remove a filter.');
	});

	test('junk in the URL is redirected to the canonical address', async ({ page }) => {
		await open(page, '/search?q=&competition=&from=abc&sort=known&utm_source=x');
		await expect(page).toHaveURL('/search');
		await open(page, '/search?to=2005&from=2010&competition=AMC8');
		await expect(page).toHaveURL('/search?competition=amc8&from=2005&to=2010');
	});

	test('a query of nothing but quotes is no filter', async ({ page }) => {
		await open(page, '/search?q=%22');
		await expect(page).toHaveURL('/search');
		await expect(page.getByTestId('result-count')).toHaveText(/^[\d,]+ problems\s*$/);
		await expect(page).toHaveTitle(/^Search/);
	});
});

// was: a stale or made-up cursor gave an empty page under a count, and a page had several addresses
test.describe('one page of results has one address', () => {
	// a well-formed cursor that points past the end of every list
	const PAST_THE_END = encodeCursor({ s: 'newest', d: 'n', k: [999_999] });
	const NEWEST = '/search?sort=newest';

	test('a cursor past the end goes to the first page, not to an empty one', async ({
		page,
		request
	}) => {
		const response = await request.get(`${NEWEST}&cursor=${PAST_THE_END}`, { maxRedirects: 0 });
		expect(response.status()).toBe(307);
		expect(response.headers().location).toBe(NEWEST);

		await open(page, `${NEWEST}&cursor=${PAST_THE_END}`);
		await expect(page).toHaveURL(NEWEST);
		await expect(page.getByTestId('no-results')).toHaveCount(0);
		await expect(page.getByTestId('result')).toHaveCount(20);
		await expect(page.getByTestId('result-count')).toHaveText(/^[\d,]+ problems\s*$/);
	});

	test('a cursor that is not one is dropped from the address', async ({ page, request }) => {
		for (const [from, to] of [
			['/search?cursor=abc', '/search'],
			['/search?competition=aime&cursor=abc', '/search?competition=aime'],
			['/search?q=triangle&cursor=e30', '/search?q=triangle'],
			['/search?q=zzzzqqqqxxxx&cursor=abc', '/search?q=zzzzqqqqxxxx']
		]) {
			const response = await request.get(from, { maxRedirects: 0 });
			expect(response.status(), from).toBe(307);
			expect(response.headers().location, from).toBe(to);
		}
		await open(page, '/search?cursor=abc');
		await expect(page).toHaveURL('/search');
		await expect(page.getByTestId('prev-page')).toBeDisabled();
	});

	test('a cursor from another sort order does not restart silently under its address', async ({
		page
	}) => {
		await open(page, '/search?competition=aime');
		const next = await page.getByTestId('next-page').getAttribute('href');
		const cursor = new URL(next!, 'http://x').searchParams.get('cursor')!;
		await open(page, `/search?competition=aime&sort=oldest&cursor=${cursor}`);
		await expect(page).toHaveURL('/search?competition=aime&sort=oldest');
		await expect(page.getByTestId('prev-page')).toBeDisabled();
		await expect(page.getByRole('link', { name: 'First page' })).toHaveCount(0);
	});

	test('a page has the same address going back as going forward', async ({ page }) => {
		await open(page, '/search?competition=aime');
		await page.getByTestId('next-page').click();
		await expect(page).toHaveURL(/cursor=/);
		const secondUrl = page.url();
		const second = await cardTitles(page);
		await page.getByTestId('next-page').click();
		await expect(page.getByTestId('result').first()).not.toContainText(second[0]);
		expect(page.url()).not.toBe(secondUrl);

		await page.getByTestId('prev-page').click();
		await expect(page).toHaveURL(secondUrl);
		expect(await cardTitles(page)).toEqual(second);

		// and the first page has no cursor at all, however it is reached
		await page.getByTestId('prev-page').click();
		await expect(page).toHaveURL('/search?competition=aime');
		await expect(page.getByTestId('prev-page')).toBeDisabled();
		await expect(page.getByRole('link', { name: 'First page' })).toHaveCount(0);
	});
});

// was: hydration put every list of the form back to what the address said
test.describe('search before the scripts have loaded', () => {
	test('keeps what the reader has filled in when they do load', async ({ page }) => {
		const release = await holdScripts(page);
		await page.goto('/search?competition=amc8');
		await page.getByLabel('Search for').fill('circle');
		const contests = filterMenu(page, 'Contest');
		await contests.tick('AMC 8');
		await contests.tick('AMC 10');
		// without script a menu is closed by its button
		await contests.button.click();
		await filterMenu(page, 'Topic').tick('Geometry');
		await filterMenu(page, 'Topic').button.click();
		await filterMenu(page, 'Years').open();
		await page.getByLabel('Years from').fill('2010');
		await filterMenu(page, 'Years').button.click();
		await filterMenu(page, 'Difficulty').open();
		await page.getByLabel('Difficulty to').fill('4');
		await filterMenu(page, 'Difficulty').button.click();
		await filterMenu(page, 'Answer').tick('Multiple choice');
		// a list submits by script; before that its choice waits for the button
		await page.getByLabel('Sort').selectOption('oldest');

		release();
		await interactive(page);
		await expect(page.getByLabel('Search for')).toHaveValue('circle');
		await expect(filterMenu(page, 'Contest').button).toHaveText('Contest AMC 10');
		await expect(filterMenu(page, 'Topic').button).toHaveText('Topic Geometry');
		await expect(page.getByLabel('Years from')).toHaveValue('2010');
		await expect(page.getByLabel('Difficulty to')).toHaveValue('4');
		await expect(filterMenu(page, 'Answer').button).toHaveText('Answer Multiple choice');
		await expect(page.getByLabel('Sort')).toHaveValue('oldest');

		await page.getByRole('button', { name: 'Search' }).click();
		await expect(page).toHaveURL(
			'/search?q=circle&competition=amc10&from=2010&topic=geometry&dmax=4&answer=multiple-choice&sort=oldest'
		);
	});

	test('submits and pages without waiting for them', async ({ page }) => {
		await holdScripts(page);
		await page.goto('/search');
		await filterMenu(page, 'Contest').tick('AIME');
		await page.getByRole('button', { name: 'Search' }).click();
		await expect(page).toHaveURL('/search?competition=aime');
		await page.getByTestId('next-page').click();
		await expect(page).toHaveURL(/\/search\?competition=aime&cursor=[\w-]+$/);
		await expect(page.getByTestId('result')).toHaveCount(20);
	});
});

test.describe('search without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	// was: both were empty in the HTML, and gone with the next filter that was set
	test('keeps the words and the years when a filter is added', async ({ page }) => {
		await page.goto('/search?q=triangle&from=2010');
		await expect(page.getByLabel('Search for')).toHaveValue('triangle');
		await filterMenu(page, 'Contest').tick('AMC 10');
		await page.getByRole('button', { name: 'Search' }).click();
		await expect(page).toHaveURL('/search?q=triangle&competition=amc10&from=2010');
	});

	test('works as a plain form', async ({ page }) => {
		await page.setViewportSize(TABLET);
		await page.goto('/search');
		await page.getByText('Filters', { exact: true }).click();
		await page.getByLabel('Search for').fill('likely');
		await filterMenu(page, 'Contest').tick('AMC 8');
		await expect(filterMenu(page, 'Contest').field).toBeHidden();
		await page.getByRole('button', { name: 'Search' }).click();
		await expect(page).toHaveURL('/search?q=likely&competition=amc8');
		await expect(page.getByTestId('result').first()).toContainText('AMC 8');

		// a topic is understood here as well, beside the contest that is chosen
		await page.getByLabel('Search for').fill('probability');
		await page.getByRole('button', { name: 'Search' }).click();
		await expect(page).toHaveURL('/search?q=probability&competition=amc8');
		await expect(activeFilters(page)).toHaveText([/Remove\s+AMC 8/, /Remove\s+Probability/]);
		const titles = await cardTitles(page);
		expect(titles.length).toBeGreaterThan(0);
		for (const title of titles) expect(title).toContain('AMC 8');
		await page.getByRole('link', { name: /^Remove Probability/ }).click();
		await page.getByTestId('next-page').click();
		await expect(page).toHaveURL(/cursor=/);
	});
});
