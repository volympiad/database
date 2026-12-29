<script lang="ts">
	import { shortNameBeside } from '#lib/competition-names.ts';
	import type { ListedCompetition } from '#lib/find-competitions.ts';
	import { plural, yearRange } from '#lib/labels.ts';

	/** Contests one below the other: the name, how it is known, its years and the number of its problems. */
	let {
		competitions,
		countryOf
	}: {
		competitions: ListedCompetition[];
		/** Its country where the list has several; without it nothing is said of that. */
		countryOf?: (competition: ListedCompetition) => string | null;
	} = $props();
</script>

<ul data-testid="competitions">
	{#each competitions as competition (competition.slug)}
		{const { slug, name, firstYear, lastYear, problemCount } = $derived(competition)}
		{const shortName = $derived(shortNameBeside(competition))}
		<li class="gap-x-6 py-1 sm:flex sm:items-baseline sm:justify-between">
			<span class="min-w-0">
				<a href="/competition/{slug}" class="underline-offset-4 hover:underline">{name}</a>
				{#if shortName}
					<span class="inline-block text-sm text-muted-foreground">{shortName}</span>
				{/if}
			</span>
			<span class="shrink-0 text-sm text-muted-foreground tabular-nums max-sm:block">
				{[countryOf?.(competition), yearRange(firstYear, lastYear), plural(problemCount, 'problem')]
					.filter(Boolean)
					.join(' · ')}
			</span>
		</li>
	{/each}
</ul>
