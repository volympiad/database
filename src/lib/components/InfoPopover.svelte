<script lang="ts">
	import InfoIcon from '@lucide/svelte/icons/info';
	import type { Snippet } from 'svelte';
	import { cn } from '#lib/utils.js';
	import { closesItself } from './closes-itself.ts';
	import { opensInPassing } from './opens-in-passing.ts';

	/**
	 * A label, and behind it an "i" that opens a short explanation: under the mouse, for the keyboard, by a click or a
	 * tap, and without script as well. Escape closes it. It takes the width of its column and is no part of a
	 * paragraph: give it a line of its own. Judge copies this file.
	 */
	let {
		name,
		label,
		class: className,
		children
	}: {
		/** What the "i" is called for who cannot see it: "About the estimate". */
		name: string;
		label: Snippet;
		class?: string;
		/** At most two short sentences, and a link to more. */
		children: Snippet;
	} = $props();
</script>

<div class={cn('relative flex items-center gap-0.5', className)}>
	{@render label()}
	<details class="group print:hidden" {@attach opensInPassing} {@attach closesItself}>
		<summary
			class="flex size-6 cursor-pointer list-none items-center justify-center text-muted-foreground transition-colors group-open:text-foreground hover:text-foreground [&::-webkit-details-marker]:hidden"
		>
			<InfoIcon class="size-4" aria-hidden="true" />
			<span class="sr-only">{name}</span>
		</summary>
		<!-- the padding leads the mouse from the "i" to the words without leaving them -->
		<div class="absolute top-full left-0 z-20 w-72 max-w-full pt-1">
			<div
				class="grid gap-2 border border-foreground bg-popover p-3 font-sans text-sm font-normal text-popover-foreground shadow-md"
			>
				{@render children()}
			</div>
		</div>
	</details>
</div>
