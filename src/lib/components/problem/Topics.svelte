<script lang="ts">
	import SubjectMark from '#lib/components/SubjectMark.svelte';
	import { problemLabel } from '#lib/labels.ts';
	import { searchHref } from '#lib/search-params.ts';
	import { tellingPlaces } from '#lib/telling-places.ts';
	import type { ProblemDetail } from '#lib/vodb-model.ts';

	/**
	 * The subjects of a problem and the topics below them, each a link to its problems, and the numbers it has
	 * elsewhere that tell its subject. They tell how it may be solved, so they are folded away until the reader
	 * asks. Give every problem its own (`{#key problem.id}`).
	 */
	let { problem }: { problem: ProblemDetail } = $props();

	const topics = $derived([
		...problem.subjects,
		...problem.topics.filter(({ parent }) => parent !== null)
	]);
	const telling = $derived(tellingPlaces(problem));
</script>

{#if topics.length > 0 || telling.length > 0}
	<details class="group text-sm print:hidden" data-testid="topics">
		<summary class="disclosure underline-offset-4 hover:underline">
			<span class="group-open:hidden">Show topics</span>
			<span class="hidden group-open:inline">Hide topics</span>
		</summary>
		<ul class="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-muted-foreground">
			{#each topics as { slug, name } (slug)}
				<li>
					<a
						href={searchHref({ filters: { topics: [slug] } })}
						class="flex items-baseline gap-1.5 underline-offset-4 hover:text-foreground hover:underline"
					>
						<SubjectMark topic={slug} />{name}
					</a>
				</li>
			{/each}
		</ul>
		{#each telling as place (place.contest?.slug ?? place.competition.slug)}
			<p class="mt-2.5 text-muted-foreground">
				{place.contest?.name ?? place.competition.shortName} ·
				{#if place.label !== null}
					<a href="/problem/{place.slug}" class="text-link">{problemLabel(place.label)}</a>
				{:else}
					“{place.printedLabel}”
				{/if}
			</p>
		{/each}
	</details>
{/if}
