<script lang="ts">
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { Button } from '#lib/components/ui/button/index.js';
	import { formatCount } from '#lib/labels.ts';
	import type { MissingYears } from './missing-years.ts';
	import type { SearchInstead } from './searches-instead.ts';

	let {
		missing,
		leftOut,
		isUnknownContest,
		wider,
		isCorrected,
		hasSeveralWords,
		hasFilters
	}: {
		/** Contests and years are all that was asked for. */
		missing: MissingYears | null;
		/** The well-known contest that the words name, and that is not there. */
		leftOut: string | null;
		/** The words are the name of a contest that is not there. */
		isUnknownContest: boolean;
		wider: SearchInstead | null;
		/** Whether "Did you mean" stands above. */
		isCorrected: boolean;
		hasSeveralWords: boolean;
		hasFilters: boolean;
	} = $props();

	const title = $derived.by(() => {
		if (missing) return missing.title;
		if (leftOut) return `${leftOut} isn’t in the Database`;
		return isUnknownContest ? 'No contest found' : 'No problems found';
	});
	/** What there is to take away from this search. */
	const advice = $derived.by(() => {
		if (missing || leftOut || isUnknownContest || isCorrected) return null;
		if (hasSeveralWords && hasFilters) return 'Try fewer words, or remove a filter.';
		if (hasSeveralWords) return 'Try fewer words.';
		return hasFilters ? 'Remove a filter.' : null;
	});
	const ways = $derived(missing?.contests ?? [{ name: 'Browse contests', href: '/competitions' }]);
</script>

<div class="border-t border-foreground py-8" data-testid="no-results">
	<p class="title-section">{title}</p>
	{#if wider}
		<p class="mt-2 text-pretty">
			<a href={wider.href} class="text-link">
				Search all problems for <span class="font-medium">“{wider.words}”</span>
				<span class="whitespace-nowrap">
					({formatCount(wider.total)} found)
					<ArrowRightIcon class="inline size-3.5 align-[-0.125em]" aria-hidden />
				</span>
			</a>
		</p>
	{:else if advice}
		<p class="mt-1 text-muted-foreground">{advice}</p>
	{/if}
	<div class="mt-4 flex flex-wrap gap-2">
		{#each ways as { name, href } (href)}
			<Button {href} variant="outline">{name}</Button>
		{/each}
	</div>
</div>
