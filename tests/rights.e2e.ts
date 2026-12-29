/** The rights page states what the database holds, no more. */
import { expect, open, test } from './support.ts';

// was: /rights promised that no source forbidding reuse is imported, which the data contradicted
test.describe('what /rights says about sources is what the data says', () => {
	test('lists the sources from the database and makes no claim beyond them', async ({ page }) => {
		await open(page, '/search');
		const total = Number((await page.getByTestId('result-count').innerText()).replace(/\D/g, ''));
		expect(total).toBeGreaterThan(3000);

		await open(page, '/rights');
		const prose = page.locator('article');
		// the sentence the data contradicted, and any rewording of the same promise
		await expect(prose).not.toContainText(/do not import/i);
		await expect(prose).not.toContainText(/sources that (forbid|prohibit)/i);
		await expect(prose).not.toContainText(/only import/i);

		const rows = page.getByTestId('sources').getByRole('listitem');
		expect(await rows.count()).toBeGreaterThan(0);
		let problems = 0;
		for (const row of await rows.allInnerTexts()) {
			const [, count] = /([\d,]+)\s+problems\s*$/.exec(row) ?? [];
			problems += Number(count.replace(/,/g, ''));
		}
		// every served problem is accounted for
		expect(problems).toBe(total);

		// the row agrees with the credit line of a problem, and says no licence where none is recorded
		const row = rows.filter({ hasText: 'AoPS Wiki' });
		await expect(row).toHaveText(/^\s*AoPS Wiki\s+[\d,]+\s+problems\s*$/);
		await expect(prose).toContainText('A problem without a license isn’t free to reuse');
		await open(page, '/problem/aime-2020-i-5');
		await expect(page.getByTestId('attribution')).toContainText('AoPS Wiki');
		await expect(page.getByTestId('attribution')).toContainText(
			'Mathematical Association of America'
		);
		await expect(page.getByTestId('attribution')).not.toContainText('License');
	});
});
