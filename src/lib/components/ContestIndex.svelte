<script lang="ts">
	import { plural } from '#lib/labels.ts';
	import type { CompetitionSummary } from '#lib/vodb-model.ts';

	/** The contests most visitors look for, by the short names they know them by. */
	let {
		contests
	}: {
		contests: Pick<CompetitionSummary, 'slug' | 'name' | 'shortName' | 'problemCount'>[];
	} = $props();
</script>

<ul class="gap-x-16 sm:columns-2 lg:columns-3" data-testid="well-known">
	{#each contests as { slug, name, shortName, problemCount } (slug)}
		<li class="break-inside-avoid">
			<a href="/competition/{slug}" title={name} class="group index-line py-1">
				<span class="group-hover:underline">{shortName}</span>
				<span class="text-sm text-muted-foreground tabular-nums">
					{plural(problemCount, 'problem')}
				</span>
			</a>
		</li>
	{/each}
</ul>
