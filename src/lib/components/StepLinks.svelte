<script lang="ts">
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { isForPage } from '#lib/keys.ts';
	import { Button } from './ui/button/index.js';

	interface Step {
		href: string;
		text: string;
		/** The whole name where the text is short for it. */
		name?: string;
	}

	/** The way to what comes before and after the page. */
	let {
		label,
		previous,
		next,
		withKeys = false,
		isWide = false
	}: {
		label: string;
		previous: Step | null;
		next: Step | null;
		/** Whether the keys "p" and "n" and the left and right arrow lead there as well. */
		withKeys?: boolean;
		/** At the end of the page: one at each side of it. */
		isWide?: boolean;
	} = $props();

	/** In letters. A longer text would make the two buttons the largest thing on a phone. */
	const LONGEST = 24;

	/** What stands on a button, and what is said of it where that is not the whole name. */
	function wordsFor(to: Step | null, otherwise: string) {
		if (!to) return { text: otherwise };
		if (to.text.length <= LONGEST) return { text: to.text, label: to.name };
		const name = to.name ?? to.text;
		return { text: otherwise, label: `${otherwise}: ${name}`, title: name };
	}

	const KEYS = { prev: 'p', next: 'n' };
	type Direction = keyof typeof KEYS;
	const DIRECTION: Partial<Record<string, Direction>> = {
		p: 'prev',
		n: 'next',
		ArrowLeft: 'prev',
		ArrowRight: 'next'
	};

	let links: HTMLElement;

	function follow(event: KeyboardEvent) {
		if (!withKeys || event.shiftKey || !isForPage(event)) return;
		const rel = DIRECTION[event.key];
		if (rel) links.querySelector<HTMLAnchorElement>(`a[rel="${rel}"]`)?.click();
	}
</script>

<svelte:window onkeydown={follow} />

{#snippet step(
	to: Step | null,
	rel: Direction,
	{ text, label, title }: ReturnType<typeof wordsFor>
)}
	<Button
		href={to?.href}
		rel={to ? rel : undefined}
		disabled={!to}
		aria-label={label}
		{title}
		aria-keyshortcuts={to && withKeys ? KEYS[rel] : undefined}
		variant="outline"
		size="sm"
		class="h-auto min-h-8 min-w-0 shrink py-1 text-left whitespace-normal tabular-nums"
	>
		{#if rel === 'prev'}<ArrowLeftIcon />{/if}
		{text}
		{#if rel === 'next'}<ArrowRightIcon />{/if}
		{#if to && withKeys}<kbd class="key" aria-hidden="true">{KEYS[rel]}</kbd>{/if}
	</Button>
{/snippet}

<nav bind:this={links} aria-label={label} class={['flex gap-2', isWide && 'justify-between']}>
	{@render step(previous, 'prev', wordsFor(previous, 'Previous'))}
	{@render step(next, 'next', wordsFor(next, 'Next'))}
</nav>
