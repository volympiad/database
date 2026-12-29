<script lang="ts">
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import XIcon from '@lucide/svelte/icons/x';
	import type { Snippet } from 'svelte';
	import { closesItself } from './closes-itself.ts';

	/**
	 * A filter that opens: it says its name, or what is chosen, and then has a cross that takes the choice back.
	 * Its box is below it on a wide screen, and as wide as the positioned element around the filters on others.
	 */
	let {
		label,
		chosen,
		clearHref,
		isWide = false,
		opens = 'right',
		ontoggle,
		children
	}: {
		label: string;
		/** `null` while nothing is. */
		chosen: string | null;
		/** The search without it. */
		clearHref: string;
		/** For a list whose lines are long. */
		isWide?: boolean;
		/** To which side its box is wider than itself. */
		opens?: 'left' | 'right';
		ontoggle?: (event: { currentTarget: HTMLDetailsElement }) => void;
		children: Snippet;
	} = $props();

	const id = $props.id();
	let summary: HTMLElement;
</script>

<div class="grid min-w-0 text-sm *:[grid-area:1/1] lg:relative">
	<details class="group min-w-0" {ontoggle} {@attach closesItself}>
		<summary
			bind:this={summary}
			class="flex h-9 cursor-pointer list-none items-center justify-between gap-2 border border-input bg-background px-2.5 transition-colors hover:border-foreground [&::-webkit-details-marker]:hidden"
			aria-labelledby="{id}-label {id}-chosen"
		>
			<span id="{id}-label" class={chosen === null ? undefined : 'sr-only'}>{label}</span>
			{#if chosen !== null}
				<span id="{id}-chosen" class="truncate font-medium">{chosen}</span>
			{/if}
			<ChevronDownIcon
				class="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
				aria-hidden
			/>
		</summary>
		<div
			class={[
				'absolute inset-x-0 z-20 mt-1 border border-foreground bg-popover shadow-md',
				opens === 'left' ? 'lg:left-auto' : 'lg:right-auto',
				isWide ? 'lg:w-[26rem]' : 'lg:w-60'
			]}
		>
			{@render children()}
		</div>
	</details>
	{#if chosen !== null}
		<a
			href={clearHref}
			class="z-10 m-px flex h-[2.125rem] w-8 items-center justify-center justify-self-end bg-background text-muted-foreground transition-colors hover:text-foreground"
			aria-label="Clear {label.toLowerCase()}"
			data-sveltekit-reset="false"
			onclick={() => summary.focus()}
		>
			<XIcon class="size-4" aria-hidden />
		</a>
	{/if}
</div>
