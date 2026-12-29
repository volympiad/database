<script lang="ts">
	import ContestIndex from '#lib/components/ContestIndex.svelte';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { byCountry, findCompetitions, type CountrySection } from '#lib/find-competitions.ts';
	import { plural } from '#lib/labels.ts';
	import { leftOutContest } from '#lib/left-out.ts';
	import { MAX_QUERY_LENGTH, PARAM, searchHref } from '#lib/search-params.ts';
	import { pageTitle } from '#lib/site.ts';
	import { wellKnownOf } from '#lib/well-known.ts';
	import CompetitionList from './CompetitionList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The list follows the typing; without script the form asks the server for the same list.
	let query = $derived(data.query);
	const isLooking = $derived(query.trim() !== '');
	const countries = $derived(byCountry(data.groups));
	const found = $derived(isLooking ? findCompetitions(countries, query) : []);
	const listed = $derived(found.flatMap(({ competitions }) => competitions));
	const leftOut = $derived(listed.length === 0 ? leftOutContest(query) : null);
	const countryBySlug = $derived(
		new Map(
			found.flatMap(({ name, code, competitions }) =>
				competitions.map(({ slug }) => [slug, code && name] as const)
			)
		)
	);
	const wellKnown = $derived(wellKnownOf(data.groups.flatMap(({ competitions }) => competitions)));
	/** Two columns of their own, so that a country that opens moves only those below it. */
	const columns = $derived.by(() => {
		const half = Math.ceil(countries.length / 2);
		return [countries.slice(0, half), countries.slice(half)];
	});
</script>

<svelte:head>
	<title>{pageTitle('Contests')}</title>
	<meta
		name="description"
		content="{plural(
			countries.reduce((sum, { competitions }) => sum + competitions.length, 0),
			'math contest'
		)} by country, with the problems of every year."
	/>
</svelte:head>

{#snippet country({ name, competitions }: CountrySection)}
	<details class="border-b" data-testid="country">
		<summary class="group disclosure w-full py-1.5">
			<h3 class="underline-offset-4 group-hover:underline">{name}</h3>
			<span class="ml-auto text-sm text-muted-foreground tabular-nums">
				{plural(competitions.length, 'contest')}
			</span>
		</summary>
		<div class="pb-4 pl-4"><CompetitionList {competitions} /></div>
	</details>
{/snippet}

<div class="container py-6 md:py-10">
	<PageHeading title="Contests" />
	<form method="GET" class="mt-6 flex max-w-[46rem]" role="search">
		<Input
			name={PARAM.q}
			type="search"
			aria-label="Find a contest"
			placeholder="Name, organizer, or country"
			maxlength={MAX_QUERY_LENGTH}
			autocomplete="off"
			bind:value={query}
			class="h-11 min-w-0 flex-1 border-r-0 text-base focus-visible:relative md:text-base"
		/>
		<Button type="submit" class="h-11 px-5 text-base">Find</Button>
	</form>
	<p
		class={['mt-3 text-sm text-muted-foreground', listed.length === 0 && 'sr-only']}
		role="status"
		data-testid="competition-count"
	>
		{isLooking ? plural(listed.length, 'contest') : ''}
	</p>

	{#if !isLooking}
		{#if wellKnown.length > 0}
			<section aria-labelledby="popular" class="mt-8 border-t border-foreground pt-3">
				<h2 id="popular" class="title-section">Popular</h2>
				<div class="mt-2"><ContestIndex contests={wellKnown} /></div>
			</section>
		{/if}
		<section aria-labelledby="countries" class="mt-10 border-t border-foreground pt-3">
			<h2 id="countries" class="title-section">By country</h2>
			<div class="mt-2 grid gap-x-16 lg:grid-cols-2">
				{#each columns as column, index (index)}
					<div>
						{#each column as section (section.code)}{@render country(section)}{/each}
					</div>
				{/each}
			</div>
		</section>
	{:else if listed.length > 0}
		<div class="mt-3 border-t border-foreground pt-2">
			<CompetitionList
				competitions={listed}
				countryOf={({ slug }) => countryBySlug.get(slug) ?? null}
			/>
		</div>
	{:else}
		<div class="mt-8 border-t border-foreground pt-6" data-testid="no-competitions">
			{#if leftOut}
				<p class="title-section">{leftOut} isn’t in the Database</p>
			{:else}
				<p class="title-section">No contests found</p>
				<Button href={searchHref({ filters: { q: query.trim() } })} variant="outline" class="mt-3">
					Search problems
				</Button>
			{/if}
		</div>
	{/if}
</div>
