/** How a `<details>` that is a menu or a list to choose from closes. Judge copies this file. */
import type { Attachment } from 'svelte/attachments';
import { on } from 'svelte/events';

/** Closes a `<details>` and leaves the keyboard on what opens it. */
export function closeByHand(details: HTMLDetailsElement): void {
	details.open = false;
	details.querySelector('summary')?.focus();
}

/** Closes it by Escape, and when something else on the page is used. */
export const closesItself: Attachment<HTMLDetailsElement> = (details) => {
	const leave = ({ target }: Event) => {
		if (target instanceof Node && !details.contains(target)) details.open = false;
	};
	const stops = [
		on(document, 'pointerdown', leave),
		on(document, 'focusin', (event) => {
			// Words that are pressed take no focus: it goes to what holds the menu and can have it, such as <main>.
			const isAround = event.target instanceof Node && event.target.contains(details);
			if (!isAround) leave(event);
		}),
		on(details, 'keydown', ({ key }) => {
			if (key === 'Escape' && details.open) closeByHand(details);
		})
	];
	return () => stops.forEach((stop) => stop());
};
