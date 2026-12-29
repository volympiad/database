/** The problem page: statement, answer key, attribution, and what must never be on it. */
import type { Page } from '@playwright/test';
import { expect, open, renderedText, test } from './support.ts';
import { ANSWER_TYPES, answerLine } from '../src/lib/catalogue/answer-types.ts';

test.describe('problem page', () => {
	test('renders mathematics with self-hosted KaTeX', async ({ page }) => {
		await open(page, '/problem/amc10-2018-a-8');
		const statement = page.locator('.vo-statement');
		await expect(statement).toContainText('Joe has a collection of');
		expect(await statement.locator('.katex').count()).toBeGreaterThan(5);
		await expect(statement.locator('.katex-error')).toHaveCount(0);
		await expect(statement.locator('img')).toHaveCount(0);
		// the KaTeX stylesheet is applied: the MathML copy is visually hidden, glyphs use its fonts
		await expect(statement.locator('.katex-mathml').first()).toHaveCSS('position', 'absolute');
		await expect(statement.locator('.katex').first()).toHaveCSS('font-family', /KaTeX_Main/);
		expect(await page.evaluate(() => document.fonts.check('16px KaTeX_Main'))).toBe(true);
	});

	// was: "= 0" at the end of an equation behind a scroll bar, with free space beside it
	test('a displayed formula has the whole column before it scrolls', async ({ page }) => {
		await open(page, '/problem/amc10-2018-a-8');
		const statement = page.locator('.vo-statement');
		const widthOf = () => statement.evaluate((element) => element.getBoundingClientRect().width);
		const column = await statement.evaluate((element) => element.parentElement!.clientWidth);
		expect(await widthOf()).toBeLessThan(column);
		await statement.evaluate((element) => {
			element.innerHTML = '<p>Text. <span class="katex-display"></span></p>';
		});
		expect(await widthOf()).toBe(column);
	});

	test('shows a figure from our own origin', async ({ page }) => {
		await open(page, '/problem/amc10-2016-a-11');
		const figure = page.locator('.vo-statement figure.vo-figure img');
		await expect(figure).toHaveCount(1);
		await expect(figure).toHaveAttribute('src', /^\/assets\/[0-9a-f]+\.svg$/);
		await expect(figure).toBeVisible();
		await expect
			.poll(() => figure.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
			.toBe(true);
	});

	test('shows currency dollars as dollars, in formulas and in text', async ({ page }) => {
		// "$24.50" written as a formula on the wiki
		await open(page, '/problem/amc12-2014-a-2');
		const statement = page.locator('.vo-statement');
		await expect(statement.locator('.katex-error')).toHaveCount(0);
		await expect(
			statement.locator('.katex-html').filter({ hasText: '$24.50' }).first()
		).toBeVisible();
		expect(await renderedText(page)).toContain('is $24.50.');
		expect(await renderedText(page)).not.toContain('\\$');

		// a dollar sign in running text
		await open(page, '/problem/amc8-2013-2');
		const text = page.locator('.vo-statement');
		await expect(text.locator('.katex-error')).toHaveCount(0);
		expect(await renderedText(page)).toMatch(/\$\d/);
		expect(await renderedText(page)).not.toContain('\\$');
	});

	test('a printed problem is its title, its text and its credit, and the answer once it is there', async ({
		page
	}) => {
		await open(page, '/problem/amc10-2018-a-8');
		await page.emulateMedia({ media: 'print' });
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		await expect(page.locator('.vo-statement')).toBeVisible();
		await expect(page.getByTestId('attribution')).toBeVisible();
		await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0);
		for (const hidden of ['button', 'navigation', 'complementary'] as const) {
			await expect(page.getByRole(hidden)).toHaveCount(0);
		}

		await page.emulateMedia({ media: 'screen' });
		await page.getByRole('button', { name: 'Show answer' }).click();
		await expect(page.getByTestId('answer-value')).toBeVisible();
		await page.emulateMedia({ media: 'print' });
		await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Answer']);
	});

	test('keeps the answer on the server until it is asked for', async ({ page, request }) => {
		const html = await (await request.get('/problem/amc10-2018-a-8')).text();
		expect(html).not.toContain('answer-value');
		expect(html).not.toContain('"accepted"');

		await open(page, '/problem/amc10-2018-a-8');
		await expect(page.getByTestId('answer-value')).toHaveCount(0);
		const reveal = page.waitForResponse(
			(response) => response.request().method() === 'POST' && response.url().includes('?/reveal')
		);
		await page.getByRole('button', { name: 'Show answer' }).click();
		expect((await reveal).status()).toBe(200);
		await expect(page.getByTestId('answer-value')).toHaveText(/^(C|\(C\) 2.*)$/);
		// was: the focus fell to the top of the page with the button that had it
		await expect(page.getByRole('group', { name: 'Answer' })).toBeFocused();
		await expect(page).toHaveURL('/problem/amc10-2018-a-8');

		// the answer does not follow the reader to the next problem
		await page.getByRole('link', { name: 'Problem 9' }).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('2018 AMC 10A Problem 9');
		await expect(page.getByTestId('answer-value')).toHaveCount(0);
	});

	test('lists the other papers of a shared problem, with its number there', async ({ page }) => {
		await open(page, '/problem/amc10-2016-a-11');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('2016 AMC 10A Problem 11');
		const appearances = page.getByTestId('appearances').getByRole('listitem');
		// was: the paper it is shown in as well
		await expect(appearances).toHaveText([/^\s*2016 AMC 12A · Problem\s8\s*$/]);
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
			'href',
			/\/problem\/amc12-2016-a-8$/
		);
		await page.getByTestId('appearances').getByRole('link').click();
		await expect(page).toHaveURL('/problem/amc12-2016-a-8');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('2016 AMC 12A Problem 8');
	});

	test('carries an attribution line with the source and the rights page', async ({ page }) => {
		await open(page, '/problem/aime-2020-i-5');
		const attribution = page.getByTestId('attribution');
		await expect(attribution).toContainText('Mathematical Association of America');
		// none is stated, and the line does not talk about it
		await expect(attribution).not.toContainText('License');
		await expect(attribution.getByRole('link', { name: 'See the source' })).toHaveAttribute(
			'href',
			/^https:\/\/artofproblemsolving\.com\/wiki\//
		);
		await attribution.getByRole('link', { name: /Rights/ }).click();
		await expect(page).toHaveURL('/rights');
		await expect(page.getByTestId('takedown-contact')).toBeVisible();
	});

	test('redirects a legacy slug to the new address', async ({ page }) => {
		await open(page, '/problem/AMC10-2018-A-8');
		await expect(page).toHaveURL('/problem/amc10-2018-a-8');
	});

	test('walks through a paper with previous and next', async ({ page }) => {
		await open(page, '/problem/aime-2020-i-1');
		await expect(page.getByRole('button', { name: 'Previous' })).toBeDisabled();
		await page.getByRole('link', { name: 'Problem 2' }).click();
		await expect(page).toHaveURL('/problem/aime-2020-i-2');
		await page.getByRole('link', { name: 'Problem 1', exact: true }).click();
		await expect(page).toHaveURL('/problem/aime-2020-i-1');
	});

	test('the keys "n" and "p" and the arrows walk through a paper as well', async ({ page }) => {
		await open(page, '/problem/aime-2020-i-7');
		// a shortcut of the browser stays one
		await page.keyboard.press('Shift+ArrowRight');
		await page.keyboard.press('ArrowRight');
		await expect(page).toHaveURL('/problem/aime-2020-i-8');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('2020 AIME I Problem 8');
		await page.keyboard.press('ArrowLeft');
		await expect(page).toHaveURL('/problem/aime-2020-i-7');
		await page.keyboard.press('p');
		await expect(page).toHaveURL('/problem/aime-2020-i-6');
		await page.keyboard.press('n');
		await expect(page).toHaveURL('/problem/aime-2020-i-7');

		// in a field they are letters
		await page.keyboard.press('/');
		await page.keyboard.type('n p');
		await expect(page.getByLabel('Search for')).toHaveValue('n p');
		await expect(page).toHaveURL('/problem/aime-2020-i-7');
	});

	// was: a link in a chat showed the name of the site and nothing of the problem
	test('a link to it shows its text elsewhere, and no topic', async ({ request }) => {
		const html = await (await request.get('/problem/aime-2020-i-7')).text();
		const tag = (name: string) =>
			new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`).exec(html)?.[1];
		expect(tag('og:title')).toBe('2020 AIME I Problem 7');
		expect(tag('og:description')).toMatch(/^A club consisting of 11 men and 12 women/);
		expect(tag('description')).toBe(tag('og:description'));
	});

	test('copies the text as LaTeX, fetched only then', async ({ page, context }) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		const fetched: string[] = [];
		page.on('request', (request) => void fetched.push(new URL(request.url()).pathname));
		await open(page, '/problem/aime-2020-i-7');
		const ofText = () => fetched.filter((path) => path.startsWith('/latex/'));
		expect(ofText()).toEqual([]);
		await page.getByRole('button', { name: 'Copy LaTeX' }).click();
		await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
		expect(ofText()).toEqual(['/latex/en/aime-2020-i-7']);
		const copied = await page.evaluate(() => navigator.clipboard.readText());
		// comments say where it is from and whose it is, which a page of problems from many papers needs
		expect(copied).toMatch(
			/^% 2020 AIME I Problem 7, https:\/\/\S+\/problem\/aime-2020-i-7\n% (?:Problem )?© .+\nA club consisting of \$11\$ men and \$12\$ women/
		);

		// the next problem has a button of its own
		await page.keyboard.press('ArrowRight');
		await expect(page).toHaveURL('/problem/aime-2020-i-8');
		await expect(page.getByRole('button', { name: 'Copy LaTeX' })).toBeVisible();
	});

	test('a mistake is reported with the name and the address of the problem', async ({ page }) => {
		await open(page, '/problem/aime-2020-i-7');
		const link = page.getByRole('link', { name: 'Report a mistake' });
		const form = new URL((await link.getAttribute('href'))!);
		expect(form.href).toMatch(/^https:\/\/github\.com\/volympiad\/database\/issues\/new\?/);
		expect(form.searchParams.get('title')).toBe('Mistake in 2020 AIME I Problem 7');
		expect(form.searchParams.get('body')).toContain('/problem/aime-2020-i-7');
	});

	// was: "It’s an integer." beside the button of one problem, and nothing at all for another
	test('says what kind of answer it asks for, below the heading, for every kind', async ({
		page
	}) => {
		for (const [path, type] of [
			['/problem/aime-2020-i-5', 'number:integer'],
			['/problem/amc10-2018-a-8', 'select:single']
		] as const) {
			await open(page, path);
			const answer = page.getByTestId('answer');
			await expect(answer.getByRole('heading')).toHaveText('Answer');
			await expect(answer.getByTestId('answer-type')).toHaveText(answerLine(ANSWER_TYPES[type]));
		}
	});

	// was: the subject above the text of a problem that nobody has tried yet
	test('tells its topics to who asks for them, and hides them again', async ({ page }) => {
		await open(page, '/problem/amc10-2018-a-8');
		const marks = page.locator('[data-subject]').filter({ visible: true });
		await expect(marks).toHaveCount(0);
		await page.getByText('Show topics').click();
		await expect(marks).not.toHaveCount(0);
		await page.getByText('Hide topics').click();
		await expect(marks).toHaveCount(0);

		// nor are they open on the next problem
		await page.getByText('Show topics').click();
		await page.getByRole('link', { name: 'Problem 9' }).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('2018 AMC 10A Problem 9');
		await expect(marks).toHaveCount(0);
	});

	test('says how hard we think it is, and leads to how that is estimated', async ({ page }) => {
		await open(page, '/problem/amc10-2018-a-8');
		const difficulty = page.getByTestId('facts');
		await expect(difficulty.getByText(/^Estimated difficulty \d\.\d$/)).toBeVisible();
		await difficulty.locator('summary').click();
		await difficulty.getByRole('link', { name: 'How it’s estimated' }).click();
		await expect(page).toHaveURL('/about#difficulty');
		// was: the heading of the explanation lay behind the header
		const header = (await page.locator('header').first().boundingBox())!;
		const heading = page.getByRole('heading', { name: 'Estimated difficulty', exact: true });
		await expect
			.poll(async () => (await heading.boundingBox())!.y)
			.toBeGreaterThanOrEqual(header.y + header.height);
	});
});

test.describe('the explanation behind an "i"', () => {
	const PROBLEM = '/problem/amc10-2018-a-8';
	const partsOf = (page: Page) => {
		const difficulty = page.getByTestId('facts');
		return { button: difficulty.locator('summary'), link: difficulty.getByRole('link') };
	};

	test('comes and goes with the mouse, and stays after a click', async ({ page }) => {
		await open(page, PROBLEM);
		const { button, link } = partsOf(page);
		const title = page.getByRole('heading', { level: 1 });
		await button.hover();
		await expect(link).toBeVisible();
		await link.hover();
		await expect(link).toBeVisible();
		await title.hover();
		await expect(link).toBeHidden();

		await button.click();
		await title.hover();
		await expect(link).toBeVisible();
		await button.click();
		await expect(link).toBeHidden();
		await title.hover();
		await button.click();
		await title.click();
		await expect(link).toBeHidden();
	});

	test('goes by Escape, also while the mouse is on it', async ({ page }) => {
		await open(page, PROBLEM);
		const { button, link } = partsOf(page);
		await button.hover();
		await expect(link).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(link).toBeHidden();
		await button.click();
		await expect(link).toBeVisible();
	});

	test('opens for the keyboard, which leaves it by Escape or goes on', async ({ page }) => {
		await open(page, PROBLEM);
		const { button, link } = partsOf(page);
		await page.getByRole('link', { name: 'Problem 9' }).focus();
		await page.keyboard.press('Tab');
		await expect(button).toBeFocused();
		await expect(link).toBeVisible();
		await page.keyboard.press('Tab');
		await expect(link).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(link).toBeHidden();
		await expect(button).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(link).toBeVisible();
		await page.keyboard.press('Tab');
		await page.keyboard.press('Tab');
		await expect(link).toBeHidden();
	});

	test.describe('on a phone', () => {
		test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

		test('opens by a tap, inside the window, and closes by one beside it', async ({ page }) => {
			await open(page, PROBLEM);
			const { button, link } = partsOf(page);
			await button.tap();
			await expect(link).toBeVisible();
			const width = await page.evaluate(() => document.documentElement.scrollWidth);
			expect(width).toBeLessThanOrEqual(320);
			await page.getByRole('heading', { level: 1 }).tap();
			await expect(link).toBeHidden();
		});
	});

	test.describe('without script', () => {
		test.use({ javaScriptEnabled: false });

		test('opens by a click', async ({ page }) => {
			await page.goto(PROBLEM);
			const { button, link } = partsOf(page);
			await button.click();
			await link.click();
			await expect(page).toHaveURL('/about#difficulty');
		});
	});
});

// was: commands KaTeX does not know were printed as red source text
test.describe('no raw TeX on the page', () => {
	const REPAIRED: [path: string, shown: RegExp][] = [
		['/problem/amc10-2007-a-5', /\$4\.15/], // \mathdollar
		['/problem/amc10-2006-b-22', /4(¢| cents)/], // \cent in one of its two papers, the word in the other
		['/problem/amc8-2016-15', /\(A\)\s8/], // \mbox{ }
		['/problem/amc8-2016-17', /\(A\)/],
		['/problem/amc8-2016-18', /\(A\)\s36/],
		['/problem/amc8-2016-19', /\(A\)/],
		['/problem/amc8-2003-14', /F/] // \setlength{\tabcolsep}
	];

	for (const [path, shown] of REPAIRED) {
		test(`${path} renders every formula`, async ({ page }) => {
			await open(page, path);
			const statement = page.locator('.vo-statement');
			await expect(statement).toHaveCount(1);
			await expect(statement.locator('.katex-error')).toHaveCount(0);
			// KaTeX prints a command it does not know in this colour
			await expect(statement.locator('[style*="cc0000"]')).toHaveCount(0);
			const text = await renderedText(page);
			expect(text).toMatch(shown);
			expect(text).not.toMatch(/\\[a-zA-Z]+/);
		});
	}
});

test.describe('problem page without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('statements, the answer and the topics can be read', async ({ page }) => {
		await page.goto('/problem/aime-2020-i-1');
		expect(await page.locator('.vo-statement .katex').count()).toBeGreaterThan(0);
		await page.getByRole('button', { name: 'Show answer' }).click();
		await expect(page.getByTestId('answer-value')).toHaveText(/^\d+$/);
		await page.getByText('Show topics').click();
		await expect(page.getByTestId('topics').getByRole('link').first()).toBeVisible();
	});
});
