/** How an explanation behind an "i" opens, beside the click that opens any `<details>`. Judge copies this file. */
import type { Attachment } from 'svelte/attachments';
import { on } from 'svelte/events';

/**
 * Opens a `<details>` while the mouse is on it, and when the keyboard comes to it. A click keeps open what the mouse
 * has opened. It goes with `closesItself`, which closes what stays open.
 */
export const opensInPassing: Attachment<HTMLDetailsElement> = (details) => {
	/** Open for the mouse alone: it closes behind it. */
	let isInPassing = false;
	const closeBehind = () => {
		if (isInPassing) details.open = isInPassing = false;
	};
	const stops = [
		on(details, 'pointerenter', ({ pointerType }) => {
			if (pointerType === 'mouse' && !details.open) details.open = isInPassing = true;
		}),
		on(details, 'pointerleave', closeBehind),
		on(document, 'keydown', ({ key }) => {
			if (key === 'Escape') closeBehind();
		}),
		on(details, 'click', (event) => {
			const isOnSummary = event.target instanceof Element && event.target.closest('summary');
			if (isInPassing && isOnSummary) event.preventDefault();
			isInPassing = false;
		}),
		on(details, 'focusin', ({ target, relatedTarget }) => {
			// from the inside it comes back by Escape, which has just closed it
			const isFromInside = relatedTarget instanceof Node && details.contains(relatedTarget);
			const isByKeyboard = target instanceof Element && target.matches(':focus-visible');
			if (isByKeyboard && !isFromInside) details.open = true;
		})
	];
	return () => stops.forEach((stop) => stop());
};
