<script lang="ts">
	import XIcon from '@lucide/svelte/icons/x';
	import { activeFilters, topicSwitch } from '#lib/active-filters.ts';
	import SubjectMark from '#lib/components/SubjectMark.svelte';
	import type { Facets, ProblemFilters } from '#lib/vodb-model.ts';

	/** The filters in effect, each a link that takes it away. */
	let {
		asked,
		filters,
		facets
	}: {
		/** What was typed, and the filters set by hand. */
		asked: ProblemFilters;
		/** All of them, those included that the words were read as. */
		filters: ProblemFilters;
		facets: Facets;
	} = $props();

	const active = $derived(activeFilters(filters, facets, asked));
	const change = $derived(topicSwitch(filters, asked));
</script>

<ul class="flex flex-wrap items-center gap-2 text-sm" aria-label="Active filters">
	{#each active as { label, topic, joint, href } (href)}
		<li class="flex max-w-full items-center gap-2">
			{#if joint}<span class="text-muted-foreground">{joint}</span>{/if}
			<a
				{href}
				class="group flex min-w-0 items-center gap-1 border py-1 pr-1.5 pl-2.5 transition-colors hover:border-foreground"
			>
				<span class="sr-only">Remove</span>
				{#if topic}<SubjectMark {topic} class="mr-0.5" />{/if}
				<span class="truncate">{label}</span>
				<XIcon class="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
			</a>
		</li>
	{/each}
	{#if change}
		<li class="ml-1 max-sm:ml-0"><a href={change.href} class="text-link">{change.label}</a></li>
	{/if}
	<li class="ml-1 max-sm:ml-0"><a href="/search" class="text-link">Clear all</a></li>
</ul>
