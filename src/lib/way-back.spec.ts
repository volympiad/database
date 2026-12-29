import { beforeEach, expect, it, vi } from 'vitest';

const at = (path: string) => new URL(path, 'https://db.example');
const RESULTS = '/search?competition=usamo&topic=geometry&cursor=abc';
const LIST = ['/problem/usamo-2020-1', '/problem/usamo-2020-4?lang=de', '/problem/usamo-2019-2'];

/** A tab that has just loaded its first page, from `referrer`. */
async function openTab(referrer = '') {
	vi.resetModules();
	vi.stubGlobal('document', { referrer });
	return import('./way-back.ts');
}

let stored: Map<string, string>;
beforeEach(() => {
	stored = new Map();
	vi.stubGlobal('sessionStorage', {
		getItem: (key: string) => stored.get(key) ?? null,
		setItem: (key: string, value: string) => void stored.set(key, value)
	});
});

it('leads from a problem to the results it was opened from', async () => {
	const { rememberResults, wayBackFrom } = await openTab();
	rememberResults(at(RESULTS), at('/problem/usamo-2020-1'), LIST);
	expect(wayBackFrom(at('/problem/usamo-2020-1'))).toMatchObject({ href: RESULTS, isDirect: true });
	expect(wayBackFrom(at('/problem/imo-1988-6'))).toBeNull();
});

it('goes along through the problems of a paper, and is not one step back any more', async () => {
	const { rememberResults, carryOn, wayBackFrom } = await openTab();
	const [first, second] = [at('/problem/usamo-2020-1'), at('/problem/usamo-2020-2')];
	rememberResults(at(RESULTS), first, LIST);
	carryOn(first, second);
	expect(wayBackFrom(second)).toMatchObject({ href: RESULTS, isDirect: false });
	// by way of another page it is still the way from the problem, and from that page there is none
	carryOn(second, at('/about'));
	expect(wayBackFrom(at('/about'))).toBeNull();
	expect(wayBackFrom(second)).toMatchObject({ href: RESULTS, isDirect: false });
});

it('leads on to the next of the results, to the last of its page', async () => {
	const { rememberResults, carryOn, wayBackFrom } = await openTab();
	const pages = LIST.map(at);
	rememberResults(at(RESULTS), pages[0], LIST);
	expect(wayBackFrom(pages[0])?.next).toBe(LIST[1]);
	carryOn(pages[0], pages[1]);
	expect(wayBackFrom(pages[1])?.next).toBe(LIST[2]);
	carryOn(pages[1], pages[2]);
	expect(wayBackFrom(pages[2])).toEqual({ href: RESULTS, isDirect: false, next: null });
	// one of the same paper that was not found
	carryOn(pages[2], at('/problem/usamo-2019-3'));
	expect(wayBackFrom(at('/problem/usamo-2019-3'))).toEqual({
		href: RESULTS,
		isDirect: false,
		next: null
	});
});

it('is no way back to a list from a list', async () => {
	const { rememberResults, wayBackFrom } = await openTab();
	rememberResults(at(RESULTS), at('/search?q=x'), LIST);
	rememberResults(at('/competitions'), at('/problem/usamo-2020-1'), []);
	expect(wayBackFrom(at('/search?q=x'))).toBeNull();
	expect(wayBackFrom(at('/problem/usamo-2020-1'))).toBeNull();
});

it('is known in a new tab from the page that opened it, and from no other site', async () => {
	const problem = at('/problem/usamo-2020-1');
	let tab = await openTab(at(RESULTS).href);
	expect(tab.wayBackFrom(problem)).toMatchObject({ href: RESULTS, isDirect: false });
	stored.clear();
	tab = await openTab('https://elsewhere.example/search?q=x');
	expect(tab.wayBackFrom(problem)).toBeNull();
	// only the first page of a tab was opened by the other
	tab = await openTab(at(RESULTS).href);
	tab.wayBackFrom(at('/problem/imo-1988-6'));
	expect(tab.wayBackFrom(problem)).toBeNull();
});

it('does without where nothing can be stored', async () => {
	const { rememberResults, wayBackFrom } = await openTab();
	const refuse = () => {
		throw new DOMException('denied', 'SecurityError');
	};
	vi.stubGlobal('sessionStorage', { getItem: refuse, setItem: refuse });
	const problem = at('/problem/usamo-2020-1');
	rememberResults(at(RESULTS), problem, LIST);
	expect(wayBackFrom(problem)).toBeNull();
});
