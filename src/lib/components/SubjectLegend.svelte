<script lang="ts">
	import SubjectMark, { mainSubject } from './SubjectMark.svelte';

	/** The names of the shapes in a list that has no room for them beside each: only those that occur. */
	let { topics }: { topics: (string | null | undefined)[] } = $props();

	const NAMES = {
		algebra: 'Algebra',
		combinatorics: 'Combinatorics',
		geometry: 'Geometry',
		'number-theory': 'Number theory',
		other: 'Other'
	};
	const present = $derived(
		new Set(topics.map((topic) => topic && (mainSubject(topic) ?? 'other')))
	);
	const shown = $derived(Object.entries(NAMES).filter(([subject]) => present.has(subject)));
</script>

{#if shown.length > 0}
	<ul
		class="flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-muted-foreground"
		aria-label="Topics"
		data-testid="legend"
	>
		{#each shown as [subject, name] (subject)}
			<li class="flex items-center gap-1.5"><SubjectMark topic={subject} />{name}</li>
		{/each}
	</ul>
{/if}
