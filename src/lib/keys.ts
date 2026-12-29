/** Single keys that act on a whole page: "/" goes to the search field, "n" and "p" to the next and the previous problem. */

/** What needs no keys of its own, unlike a field, a choice or a box that scrolls. */
const FREE = 'body, main, a, summary, button:not([role])';

/** Whether a key is for the page: not held with another, and not for what has the focus. */
export function isForPage(event: KeyboardEvent): boolean {
	const { target } = event;
	if (event.defaultPrevented || event.isComposing) return false;
	if (event.altKey || event.ctrlKey || event.metaKey) return false;
	return target instanceof Element && target.matches(FREE) && !target.closest('[role="dialog"]');
}

/** The id of the search field: a page has at most one, in its header or in itself. */
export const SEARCH_FIELD = 'q';

/** Puts the cursor into the search field and selects what stands in it. False when the page has none in sight. */
export function goToSearchField(): boolean {
	const field = document.getElementById(SEARCH_FIELD);
	if (!(field instanceof HTMLInputElement) || field.offsetParent === null) return false;
	field.focus();
	field.select();
	return true;
}
