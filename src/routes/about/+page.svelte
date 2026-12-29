<script lang="ts">
	import Prose from '#lib/components/Prose.svelte';
	import { plural } from '#lib/labels.ts';
	import { searchHref } from '#lib/search-params.ts';
	import { links, pageTitle, site } from '#lib/site.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const stats = $derived(data.stats);
</script>

{#snippet example(q: string)}
	<a href={searchHref({ filters: { q } })}>{q}</a>
{/snippet}

<svelte:head>
	<title>{pageTitle('About')}</title>
	<meta
		name="description"
		content="How to search the {site.name}, and what the estimated difficulty of a problem means."
	/>
</svelte:head>

<Prose title="About">
	{#if stats}
		<p data-testid="holdings">
			{plural(stats.problems, 'problem')} from
			<a href="/competitions">{plural(stats.competitions, 'math contest')}</a>, with their topics,
			estimated difficulty, and answers.
		</p>
	{/if}

	<h2>Search</h2>
	<p>
		Type the name of a problem in any usual way: {@render example('2018 AMC 10A 8')},
		{@render example('IMO 1988 p6')}, {@render example('ISL 2010 G1')}. Or type a topic, or words
		from the text. Use quotation marks for an exact phrase: {@render example(
			'"nine-point circle"'
		)}.
	</p>

	<h2 id="difficulty" class="scroll-mt-[calc(var(--header-height)+1rem)]">Estimated difficulty</h2>
	<p>
		From 1 to 10, on the scale of the AoPS wiki. It’s an estimate from the contest and the problem
		number: 1 to 2 on the AMC 8, 3 to 7 on the AIME, 9.5 for the last problem of the IMO. A single
		problem can be easier or harder.
	</p>
	<p>Contests got harder over the years, so problems from before 2010 count as easier.</p>

	<h2>Who makes it</h2>
	<p>
		<a href={links.author}>Charles Ran</a>. The <a href={links.github}>source code</a> is open. The
		problems belong to their authors and organizers: see <a href="/rights">Rights</a>.
	</p>
</Prose>
