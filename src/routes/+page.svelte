<script lang="ts">
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import ContestIndex from '#lib/components/ContestIndex.svelte';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import SearchField from '#lib/components/SearchField.svelte';
	import { plural } from '#lib/labels.ts';
	import { searchHref } from '#lib/search-params.ts';
	import { pageTitle, site } from '#lib/site.ts';
	import Pythagoras from './Pythagoras.svelte';
	import SubjectCard from './SubjectCard.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const EXAMPLES = ['IMO 1988 Problem 6', '2020 AIME I', 'cyclic quadrilateral', 'prime numbers'];
</script>

<svelte:head>
	<title>{pageTitle()}</title>
	<meta name="description" content={site.description} />
	<meta property="og:title" content={site.name} />
	<meta property="og:description" content={site.description} />
	<meta property="og:url" content={site.url} />
</svelte:head>

<section class="front-panel">
	<div class="container flex items-center justify-between gap-16">
		<div class="min-w-0 flex-1 py-10 md:py-14 lg:max-w-[42rem]">
			<!-- where it takes two lines, only the last word is on the second -->
			<h1 class="title-front">{site.name.replace(' ', '\u00a0')}</h1>
			<p class="mt-4 max-w-[34rem] text-lg text-pretty" data-testid="size">
				{plural(data.problems, 'problem')} from {plural(data.competitions, 'math contest')}
			</p>
			<form method="GET" action="/search" role="search" class="mt-7">
				<SearchField place="panel" />
			</form>
			<p class="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
				Try
				{#each EXAMPLES as q (q)}
					<a href={searchHref({ filters: { q } })} class="text-link">{q}</a>
				{/each}
			</p>
		</div>
		<Pythagoras class="my-8 h-80 shrink-0 max-lg:hidden" />
	</div>
</section>

<div class="container space-y-16 pt-12 md:space-y-20">
	<section aria-labelledby="topics">
		<h2 id="topics" class="title-part">Topics</h2>
		<ul
			class="mt-6 grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-x-5 gap-y-6 sm:grid-cols-2 sm:gap-x-10 sm:gap-y-8 lg:grid-cols-4"
			data-testid="topics"
		>
			{#each data.subjects.main as subject (subject.slug)}
				<li><SubjectCard {subject} /></li>
			{/each}
		</ul>
		{#if data.subjects.other.length > 0}
			<p class="mt-6 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
				Also
				{#each data.subjects.other as { slug, name } (slug)}
					<a href={searchHref({ filters: { topics: [slug] } })} class="text-link">{name}</a>
				{/each}
			</p>
		{/if}
	</section>

	<section aria-labelledby="contests">
		<div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
			<h2 id="contests" class="title-part">Contests</h2>
			<a href="/competitions" class="inline-flex items-center gap-1 text-sm text-link">
				All contests <ArrowRightIcon class="size-3.5" />
			</a>
		</div>
		<div class="mt-5"><ContestIndex contests={data.wellKnown} /></div>
	</section>

	{#if data.featured.length > 0}
		<section aria-labelledby="today">
			<h2 id="today" class="title-part">Today’s problems</h2>
			<ul class="mt-5 grid gap-x-10 gap-y-7 sm:grid-cols-2 lg:grid-cols-4" data-testid="featured">
				{#each data.featured as problem (problem.id)}
					<li class="min-w-0 border-t pt-4">
						<ProblemCard {problem} class="h-full [&_.vo-statement]:text-base" />
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>
