/** What a query names: contests, papers and topics, understood, offered and suggested. */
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

/** The topic chosen in the list of topics. */
const TRIGONOMETRY = /^\s*Topic\s+Trigonometr/;

const query = (page: Page) => page.getByLabel('Search for');
const chips = (page: Page) =>
	page.getByRole('list', { name: 'Active filters' }).getByRole('link', { name: /^Remove/ });
const offers = (page: Page) => page.getByTestId('offers').getByRole('link');
const suggestions = (page: Page) =>
	page.getByRole('listbox', { name: 'Suggestions' }).getByRole('option');

async function search(page: Page, text: string) {
	await query(page).fill(text);
	await query(page).press('Enter');
}

const contests = (page: Page) => filterMenu(page, 'Contest');
const topics = (page: Page) => filterMenu(page, 'Topic');
const years = (page: Page) => filterMenu(page, 'Years');

test.describe('a query that names a contest or a topic', () => {
	test('is shown as filters that can be taken away, and stays in the field', async ({ page }) => {
		await page.setViewportSize(TABLET);
		await open(page, '/search');
		await search(page, 'amc 10 geometry triangle');
		await expect(page).toHaveURL('/search?q=amc+10+geometry+triangle');
		await expect(query(page)).toHaveValue('amc 10 geometry triangle');
		await expect(chips(page)).toHaveText(['Remove “triangle”', 'Remove AMC 10', 'Remove Geometry']);
		await page.getByText('Filters (2)').click();
		await expect(topics(page).button).toHaveText('Topic Geometry');
		await expect(contests(page).button).toHaveText('Contest AMC 10');
		await page.getByText('Filters (2)').click();
		for (const title of await cardTitles(page)) expect(title).toContain('AMC 10');

		await page.getByRole('link', { name: 'Remove AMC 10' }).click();
		await expect(page).toHaveURL('/search?q=triangle&topic=geometry');
	});

	test('on a wide screen its filters are in the form alone', async ({ page }) => {
		await open(page, '/search?q=amc+10+geometry+triangle');
		await expect(contests(page).button).toHaveText('Contest AMC 10');
		await expect(topics(page).button).toHaveText('Topic Geometry');
		await expect(chips(page)).toHaveCount(0);
		await page.getByRole('link', { name: 'Clear all' }).click();
		await expect(page).toHaveURL('/search');
		await expect(page.getByRole('link', { name: 'Clear all' })).toHaveCount(0);
	});

	test('a year alone is that year, and the number is one click away', async ({ page }) => {
		await open(page, '/search');
		await search(page, '2015');
		await expect(years(page).button).toHaveText('Years 2015');
		for (const title of await cardTitles(page)) expect(title).toContain('2015');
		await page.getByRole('link', { name: '“2015” in the text of a problem' }).click();
		await expect(page).toHaveURL('/search?q=%222015%22');
		await expect(years(page).button).toHaveText('Years');
		await expect(page.locator('.vo-statement').first()).toContainText('2015');
	});

	test('narrows what is chosen already', async ({ page }) => {
		await open(page, '/search?competition=amc10&from=2010');
		await search(page, 'trigonometry');
		await expect(page).toHaveURL('/search?q=trigonometry&competition=amc10&from=2010');
		await expect(topics(page).button).toHaveText(TRIGONOMETRY);
		for (const title of await cardTitles(page)) expect(title).toContain('AMC 10');
	});

	// was: the filters read from one query stayed for the next, and hid what it found
	test('gives way to the next query, unlike a filter that was chosen', async ({ page }) => {
		await open(page, '/');
		await page.getByRole('link', { name: '2020 AIME I', exact: true }).click();
		await expect(page).toHaveURL('/search?q=2020+AIME+I');
		await expect(page.getByTestId('result-count')).toHaveText(/^15 problems/);
		await search(page, 'IMO 1988 Problem 6');
		await expect(page).toHaveURL('/search?q=IMO+1988+Problem+6');
		await expect(contests(page).button).toHaveText('Contest');
		await expect(years(page).button).toHaveText('Years');

		await search(page, 'AIME 2020');
		await expect(years(page).button).toHaveText('Years 2020');
		await topics(page).tick('Geometry');
		await expect(page).toHaveURL('/search?q=AIME+2020&topic=geometry');
		await search(page, 'triangle');
		await expect(page).toHaveURL('/search?q=triangle&topic=geometry');
		await expect(contests(page).button).toHaveText('Contest');
	});

	test('its filters are the reader’s once one of them is changed', async ({ page }) => {
		await open(page, '/search?q=2020+AIME');
		await years(page).type({ from: '2019' });
		await expect(page).toHaveURL('/search?competition=aime&from=2019&to=2020');
		await expect(query(page)).toHaveValue('');
		await search(page, 'triangle');
		await expect(page).toHaveURL('/search?q=triangle&competition=aime&from=2019&to=2020');
	});

	test('is looked for in the texts when it is quoted', async ({ page }) => {
		await open(page, '/search');
		await search(page, '"probability"');
		await expect(page).toHaveURL('/search?q=%22probability%22');
		await expect(page.getByTestId('result').first()).toBeVisible();
	});

	test('has one address, without the filters it takes the place of', async ({ request }) => {
		for (const address of ['q=AIME+2020&sort=', 'q=AIME+2020&competition=usamo&from=1990']) {
			const response = await request.get(`/search?${address}`, { maxRedirects: 0 });
			expect(response.status()).toBe(307);
			expect(response.headers().location).toBe('/search?q=AIME+2020');
		}
	});
});

test.describe('a query that names a paper', () => {
	test('is offered the paper first, and then its problems', async ({ page }) => {
		await open(page, '/search');
		await search(page, 'AIME 2020');
		await expect(offers(page)).toHaveText([
			/^\s*2020 AIME I: all 15 problems\s*$/,
			/^\s*2020 AIME II: all 15 problems\s*$/
		]);
		await expect(page.getByTestId('result-count')).toHaveText(/^30 problems/);
		await page.getByTestId('next-page').click();
		await expect(page.getByTestId('result-count')).toHaveText(/^21–30 of 30 problems/);
		await expect(offers(page)).toHaveCount(0);
		await page.goBack();
		await offers(page).first().click();
		await expect(page).toHaveURL('/contest/aime-2020-i');
	});

	test('has the problem it asks for on top', async ({ page }) => {
		await open(page, '/search?q=amc+10+2015+a+12');
		await expect(offers(page)).toHaveText([/2015 AMC 10A: all 25 problems/]);
		await expect(page.getByTestId('result').first()).toContainText('2015 AMC 10A Problem 12');
	});

	test('is found whatever was chosen before', async ({ page }) => {
		await open(page, '/search?competition=amc8&from=2010&to=2010');
		await search(page, 'AIME 2020 II problem 5');
		await expect(page).toHaveURL('/search?q=AIME+2020+II+problem+5');
		await expect(page.getByTestId('result').first()).toContainText('2020 AIME II Problem 5');
	});

	test('a contest is offered with all its years, and words are offered nothing', async ({
		page
	}) => {
		await open(page, '/search?q=amc+8');
		await expect(offers(page)).toHaveText([/AMC 8: all years/]);
		await open(page, '/search?q=triangle');
		await expect(offers(page)).toHaveCount(0);
	});
});

test.describe('suggestions', () => {
	test('come while typing and are reached with the arrow keys', async ({ page }) => {
		await open(page, '/search');
		await query(page).pressSequentially('amc 10 geo');
		await expect(suggestions(page).first()).toContainText('AMC 10 · Geometry');
		await expect(query(page)).toHaveAttribute('aria-expanded', 'true');
		await expect(query(page)).not.toHaveAttribute('aria-activedescendant');
		await page.keyboard.press('ArrowDown');
		await expect(suggestions(page).first()).toHaveAttribute('aria-selected', 'true');
		await expect(query(page)).toHaveAttribute(
			'aria-activedescendant',
			(await suggestions(page).first().getAttribute('id'))!
		);
		await page.keyboard.press('Enter');
		// as if it had been typed
		await expect(page).toHaveURL('/search?q=AMC+10+Geometry');
		await expect(suggestions(page)).toHaveCount(0);
		await expect(query(page)).toHaveValue('AMC 10 Geometry');
	});

	test('lead to a paper with one press', async ({ page }) => {
		await open(page, '/search');
		await query(page).pressSequentially('aime 2020');
		await suggestions(page).filter({ hasText: '2020 AIME II' }).click();
		await expect(page).toHaveURL('/contest/aime-2020-ii');
	});

	test('are never in the way of the words', async ({ page }) => {
		await open(page, '/search');
		await query(page).pressSequentially('circle');
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL('/search?q=circle');

		await query(page).fill('');
		await query(page).pressSequentially('geome');
		await expect(suggestions(page).first()).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(suggestions(page)).toHaveCount(0);
		await expect(query(page)).toHaveValue('geome');
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL('/search?q=geome');
	});

	test('keep the filters that are set', async ({ page }) => {
		await open(page, '/search?from=2010');
		await query(page).pressSequentially('aime');
		await suggestions(page).filter({ hasText: 'American Invitational' }).click();
		await expect(page).toHaveURL('/search?q=AIME&from=2010');
	});

	test('come on the front page as well', async ({ page }) => {
		await open(page, '/');
		await query(page).pressSequentially('trigon');
		await expect(suggestions(page).first()).toContainText('Trigonometr');
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(/\/search\?/);
		await expect(topics(page).button).toHaveText(TRIGONOMETRY);
	});

	test('say nothing when there is nothing to say', async ({ request }) => {
		const answer = await request.get('/search/suggestions?q=zzzz');
		expect(await answer.json()).toEqual([]);
		expect(await (await request.get('/search/suggestions')).json()).toEqual([]);
	});
});

test.describe('the lists of contests and topics', () => {
	test('are gone through with the keys, and stay open while they act', async ({ page }) => {
		await open(page, '/search');
		const { button, boxes, box } = contests(page);
		await button.press('Enter');
		await page.keyboard.press('Tab');
		await expect(boxes.first()).toBeFocused();
		await box('AMC 8').focus();
		await page.keyboard.press('Space');
		await expect(page).toHaveURL('/search?competition=amc8');
		await expect(box('AMC 8')).toBeFocused();
		await page.keyboard.press('ArrowUp');
		await page.keyboard.press('Space');
		await expect(page).toHaveURL('/search?competition=amc10&competition=amc8');

		await page.keyboard.press('Escape');
		await expect(boxes).toHaveCount(0);
		await expect(button).toBeFocused();
		await expect(button).toHaveText('Contest AMC 10, AMC 8');
	});

	// was: a press on the words gave the focus to <main>, the list closed, and nothing was chosen
	test('take a press on the words of an option, and stay open', async ({ page }) => {
		await open(page, '/search');
		await contests(page).button.click();
		const { words } = contests(page);
		await words('AMC 8').click();
		await expect(page).toHaveURL('/search?competition=amc8');
		await expect(words('AMC 8')).toBeVisible();
		await words('AIME').click();
		await expect(page).toHaveURL('/search?competition=aime&competition=amc8');
		await expect(words('AIME')).toBeVisible();
		// a press beside the list is a way out of it
		await page.getByTestId('result-count').click();
		await expect(words('AIME')).toBeHidden();
	});

	test.describe('under a finger', () => {
		test.use({ hasTouch: true, viewport: PHONE });

		test('take a tap on the words of an option, and stay open', async ({ page }) => {
			await open(page, '/search');
			await page.getByText('Filters', { exact: true }).tap();
			await topics(page).button.tap();
			// the first topic, whichever it is: the two backends name them differently
			const words = page.getByRole('group', { name: 'Topic' }).locator('label > span').first();
			await words.tap();
			await expect(page).toHaveURL('/search?topic=algebra');
			await expect(words).toBeVisible();
		});
	});

	test('several topics are any of them, or all', async ({ page }) => {
		await page.setViewportSize(TABLET);
		await open(page, '/search?topic=algebra');
		await page.getByText('Filters (1)').click();
		await topics(page).tick('Geometry');
		await expect(page).toHaveURL('/search?topic=algebra&topic=geometry');
		await page.keyboard.press('Escape');
		const count = page.getByTestId('result-count');
		const any = Number((await count.innerText()).replace(/\D/g, ''));
		await page.getByText('Filters (1)').click();
		await page.getByRole('link', { name: 'Match all topics' }).click();
		await expect(page).toHaveURL('/search?topic=algebra&topic=geometry&topics=all');
		await expect(page.getByRole('list', { name: 'Active filters' })).toContainText('and');
		expect(Number((await count.innerText()).replace(/\D/g, ''))).toBeLessThan(any);
		// on a wide screen it is beside the filters, and the others leave it so
		await page.setViewportSize({ width: 1280, height: 800 });
		await years(page).type({ from: '2000' });
		await expect(page).toHaveURL('/search?from=2000&topic=algebra&topic=geometry&topics=all');
		await page.keyboard.press('Escape');
		await page.getByRole('link', { name: 'Match any topic' }).click();
		await expect(page).toHaveURL('/search?from=2000&topic=algebra&topic=geometry');
	});

	test('a topic takes the place of the one it is in', async ({ page }) => {
		await open(page, '/search?topic=geometry');
		await topics(page).open();
		const below = page
			.getByRole('group', { name: 'Topic' })
			.locator('input[value^="geometry/"]')
			.first();
		await below.click();
		const slug = encodeURIComponent((await below.getAttribute('value'))!);
		await expect(page).toHaveURL(`/search?topic=${slug}`);
		// choosing the other means the whole of it again
		await topics(page).box('Geometry').click();
		await expect(page).toHaveURL('/search?topic=geometry');
		await page.keyboard.press('Escape');
		await page.getByRole('link', { name: 'Clear topic' }).click();
		await expect(page).toHaveURL('/search');
	});

	test('fit a phone', async ({ page }) => {
		await page.setViewportSize(PHONE);
		await open(page, '/search');
		await page.getByText('Filters', { exact: true }).click();
		for (const name of ['Topic', 'Language'] as const) {
			await filterMenu(page, name).open();
			const list = (await page.getByRole('group', { name }).boundingBox())!;
			expect(list.x, name).toBeGreaterThanOrEqual(0);
			expect(list.x + list.width, name).toBeLessThanOrEqual(PHONE.width);
			await page.keyboard.press('Escape');
		}
	});
});

test.describe('the way back', () => {
	const back = (page: Page) => page.getByRole('link', { name: 'Back to results' });

	test('leads from a problem to the page of the search it was opened from', async ({ page }) => {
		await open(page, '/search?competition=aime');
		await page.getByTestId('next-page').click();
		await expect(page).toHaveURL(/cursor=/);
		const results = page.url();
		await page.getByTestId('preview').getByRole('heading').getByRole('link').first().click();
		// a problem has one address, wherever it was found
		await expect(page).toHaveURL(/\/problem\/aime-[\w-]+$/);
		await back(page).click();
		await expect(page).toHaveURL(results);
	});

	test('goes along to the next problem, and through a new load of the page', async ({ page }) => {
		await page.setViewportSize(PHONE);
		await open(page, '/search?competition=amc8&from=2010&to=2010&sort=oldest');
		await page.getByTestId('result').nth(2).getByRole('link').first().click();
		await expect(page).toHaveURL('/problem/amc8-2010-3');
		await page
			.getByRole('navigation', { name: 'Problems in this contest' })
			.getByRole('link', { name: 'Problem 4' })
			.click();
		await expect(page).toHaveURL('/problem/amc8-2010-4');
		await page.reload();
		await interactive(page);
		await back(page).click();
		await expect(page).toHaveURL('/search?competition=amc8&from=2010&to=2010&sort=oldest');
	});

	// was: back to the list and into the next problem, twenty times over
	test('has the way on to the next of the results beside it', async ({ page }) => {
		await page.setViewportSize(PHONE);
		await open(page, '/search?q=triangle&competition=amc8');
		const [first, second, third] = await cardTitles(page);
		await page.getByRole('link', { name: first, exact: true }).click();
		const heading = page.getByRole('heading', { level: 1 });
		await expect(heading).toHaveText(first);
		const next = page.getByRole('link', { name: 'Next result' });
		for (const title of [second, third]) {
			await next.click();
			await expect(heading).toHaveText(title);
		}
		await back(page).click();
		await expect(page).toHaveURL('/search?q=triangle&competition=amc8');
	});

	test('is not there where there is none', async ({ page }) => {
		await open(page, '/problem/amc8-2010-3');
		await expect(back(page)).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Next result' })).toHaveCount(0);
	});

	test('is known to a page opened before the scripts', async ({ page }) => {
		await page.setViewportSize(PHONE);
		await open(page, '/search?competition=amc8&from=2010&to=2010&sort=oldest');
		const release = await holdScripts(page);
		await page.reload();
		await page.getByTestId('result').nth(2).getByRole('link').first().click();
		await expect(page).toHaveURL('/problem/amc8-2010-3');
		release();
		await back(page).click();
		await expect(page).toHaveURL('/search?competition=amc8&from=2010&to=2010&sort=oldest');
	});
});

const correction = (page: Page) => page.getByTestId('correction');

test.describe('a search that finds nothing', () => {
	const instead = (page: Page) => page.getByTestId('no-results').getByRole('link');

	test('leads to the same words without the filters', async ({ page }) => {
		await open(page, '/search?q=triangle&competition=amc8&from=1800&to=1801');
		await expect(instead(page).first()).toHaveText(
			/^\s*Search all problems for “triangle”\s+\([\d,]+ found\)\s*$/
		);
		await instead(page).first().click();
		await expect(page).toHaveURL('/search?q=triangle');
		await expect(page.getByTestId('result').first()).toBeVisible();
	});

	// was: "Remove a filter" to somebody who had set none
	test('of a contest in one year leads to the years there are', async ({ page }) => {
		await open(page, '/search?q=AIME+1950');
		const none = page.getByTestId('no-results');
		await expect(none).toContainText('No AIME problems from 1950');
		await expect(none).not.toContainText('Remove a filter');
		await none.getByRole('link', { name: 'AIME: all years' }).click();
		await expect(page).toHaveURL('/competition/aime');
	});

	test('of a well-known contest that is left out names it', async ({ page }) => {
		await open(page, '/search?q=MathCounts+2019');
		await expect(page.getByTestId('no-results')).toContainText('MATHCOUNTS isn’t in the Database');
		await expect(page.getByTestId('no-results')).not.toContainText('Try fewer words');
	});

	// was: problems with a word of its name in their texts, as "the closest"
	test('of a contest that is not there says so', async ({ page }) => {
		await open(page, '/search?q=Triangle+Mathematical+Olympiad+1995');
		await expect(page.getByTestId('no-results')).toContainText('No contest found');
		await expect(page.getByTestId('result')).toHaveCount(0);
		await instead(page).filter({ hasText: 'Browse contests' }).click();
		await expect(page).toHaveURL('/competitions');
	});

	test('leads to the name that was misspelled', async ({ page }) => {
		await open(page, '/search?q=probabilty');
		await expect(correction(page)).toHaveText(
			/^\s*Did you mean probability\s*\?\s*[\d,]+ problems\s*$/
		);
		await correction(page).getByRole('link').click();
		await expect(page).toHaveURL('/search?q=probability');
		await expect(page.getByTestId('result').first()).toBeVisible();
		await expect(correction(page)).toHaveCount(0);
	});

	// was: the word put right in a search of everything
	test('puts a word right without giving up the filters', async ({ page }) => {
		await open(page, '/search?q=isoceles&topic=geometry');
		await correction(page).getByRole('link', { name: 'isosceles' }).click();
		await expect(page).toHaveURL('/search?q=isosceles&topic=geometry');
		await expect(page.getByTestId('result').first()).toBeVisible();
	});

	// was: "No problems found"
	test('shows the closest where no problem has all of the words', async ({ page }) => {
		await open(page, '/search?q=isosceles+trapezoid+janitor');
		await expect(page.getByTestId('result-count')).toHaveText(
			/^\s*No exact match\. The closest:\s*$/
		);
		await expect(page.getByTestId('result').first()).toBeVisible();
	});
});
