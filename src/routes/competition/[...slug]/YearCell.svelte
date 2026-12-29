<script lang="ts">
	import { yearId } from '#lib/labels.ts';
	import type { Year } from './years.ts';

	/** A year in the grid: a link, or the year with its papers below. */
	let { of }: { of: Year } = $props();
	const { year, title, own, papers } = $derived(of);
</script>

<div
	id={yearId(year)}
	class="scroll-mt-(--header-height) wrap-anywhere tabular-nums target:bg-muted"
>
	{#if own}
		<a
			href="/contest/{own.slug}"
			aria-label={own.name}
			class="block py-1.5 underline-offset-4 hover:underline"
		>
			{title}
		</a>
	{:else}
		<p class="pt-1.5 text-sm text-muted-foreground">{title}</p>
	{/if}
	{#if papers.length > 0}
		<p class="flex flex-wrap gap-x-1 pr-1 pb-1 sm:pr-3">
			{#each papers as { contest, name } (contest.slug)}
				<a
					href="/contest/{contest.slug}"
					aria-label={contest.name}
					class="-ml-1 min-w-7 px-1 py-1 leading-5 underline-offset-4 hover:underline"
				>
					{name}
				</a>
			{/each}
		</p>
	{/if}
</div>
