/**
 * The way back to the results a page was opened from, and on to the next of them. It is kept for the
 * tab, beside the address of the page and not in it: a problem has one address, wherever it was found.
 */

export interface WayBack {
	/** The list, with its page and the problem chosen in it. */
	href: string;
	/** Whether the list is the page before this one, so that Back leads to the very place in it. */
	isDirect: boolean;
	/** The problem that comes after this one in the list; `null` at its end, and for one beside it. */
	next: string | null;
}

/** What of an address counts here. */
type Address = Pick<URL, 'pathname' | 'search' | 'origin'>;

interface Kept extends Omit<WayBack, 'next'> {
	/** The path of the page that was opened. */
	page: string;
	/** The addresses of the problems in the list, in its order. Empty when they are not known. */
	problems: string[];
}

const KEY = 'vo-results';
const RESULTS = '/search';

function keep(kept: Kept): void {
	try {
		sessionStorage.setItem(KEY, JSON.stringify(kept));
	} catch {
		// a browser that refuses to store anything has its own Back
	}
}

function kept(): Kept | null {
	try {
		return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Kept | null;
	} catch {
		return null;
	}
}

/** To be called when the reader leaves a page of results, with the addresses of its problems. */
export function rememberResults(from: Address, to: Address, problems: string[]): void {
	if (from.pathname !== RESULTS || to.pathname === RESULTS) return;
	keep({ href: from.pathname + from.search, isDirect: true, page: to.pathname, problems });
}

/** To be called when the reader goes on from a page: through the problems of a paper the way goes along. */
export function carryOn(from: Address, to: Address): void {
	const way = kept();
	const isProblem = (url: Address) => url.pathname.startsWith('/problem/');
	if (way?.page !== from.pathname) return;
	keep({ ...way, isDirect: false, page: isProblem(to) ? to.pathname : way.page });
}

let isFirstPage = true;

/** The way back from a page; `null` when it was not opened from results. */
export function wayBackFrom(page: Address): WayBack | null {
	// the first page of a tab may have been opened from the results in another
	if (isFirstPage && document.referrer && kept()?.page !== page.pathname) {
		const before = new URL(document.referrer);
		if (before.origin === page.origin && before.pathname === RESULTS) {
			const href = before.pathname + before.search;
			keep({ href, isDirect: false, page: page.pathname, problems: [] });
		}
	}
	isFirstPage = false;
	const way = kept();
	if (way?.page !== page.pathname) return null;
	const { href, isDirect, problems } = way;
	const at = problems.findIndex((problem) => problem.split('?')[0] === page.pathname);
	return { href, isDirect, next: at === -1 ? null : (problems[at + 1] ?? null) };
}
