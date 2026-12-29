<script lang="ts">
	import { problemLabel } from '#lib/labels.ts';
	import { tellingPlaces } from '#lib/telling-places.ts';
	import type { Appearance, ProblemDetail } from '#lib/vodb-model.ts';

	/** The other papers a problem was set in, with its number there. A number that tells its subject is in `Topics`. */
	let { problem, id, level }: { problem: ProblemDetail; id: string; level: 2 | 3 } = $props();

	const telling = $derived(tellingPlaces(problem));
	/** A place without a paper is under the address of the problem itself. */
	const places = $derived(
		problem.appearances.filter(
			({ slug, competition }) =>
				slug !== problem.appearance.slug || competition.slug !== problem.appearance.competition.slug
		)
	);

	/** One more than this is shown as well: a button for a single paper would take its place. */
	const SHOWN = 5;
	const isLong = $derived(places.length > SHOWN + 1);

	function linkOf(place: Appearance): { href: string; label: string | null } {
		const { contest, competition, label, slug } = place;
		if (label !== null && !telling.includes(place)) return { href: `/problem/${slug}`, label };
		return {
			href: contest ? `/contest/${contest.slug}` : `/competition/${competition.slug}`,
			label: null
		};
	}
</script>

{#snippet list(shown: Appearance[])}
	<ul class="text-sm">
		{#each shown as place (place.contest?.slug ?? place.competition.slug)}
			{const { href, label } = $derived(linkOf(place))}
			<li>
				<a {href} class="block py-1 underline-offset-4 hover:underline">
					{place.contest?.name ?? place.competition.shortName}{label === null
						? ''
						: ` · ${problemLabel(label)}`}
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

{#if places.length > 0}
	<section aria-labelledby={id} data-testid="appearances">
		<svelte:element this={`h${level}`} {id} class="title-section">Also in</svelte:element>
		{@render list(isLong ? places.slice(0, SHOWN) : places)}
		{#if isLong}
			<details class="group">
				<summary class="disclosure py-1 text-sm group-open:hidden">
					Show all {places.length}
				</summary>
				{@render list(places.slice(SHOWN))}
			</details>
		{/if}
	</section>
{/if}
