<script lang="ts">
	import { fullNameBelow } from '#lib/competition-names.ts';
	import Crumbs from '#lib/components/Crumbs.svelte';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { countryName, plural, yearId, yearRange } from '#lib/labels.ts';
	import { searchHref } from '#lib/search-params.ts';
	import { pageTitle } from '#lib/site.ts';
	import { decadesOf, groupsOf, isCompact, yearsOf, type Year } from './years.ts';
	import YearCell from './YearCell.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const competition = $derived(data.competition);
	const all = $derived(plural(competition.problemCount, 'problem'));
	const organizer = $derived.by(() => {
		const { name, organisation } = competition;
		return organisation && organisation.name !== name
			? [organisation.name, countryName(organisation.country)]
			: [];
	});

	const years = $derived(yearsOf(competition));
	/** The years with papers; what is of none is listed after them. */
	const withPapers = $derived(years.filter(({ own, papers }) => own || papers.length > 0));
	const others = $derived(
		years.flatMap(({ title, others }) => others.map((contest) => ({ title, contest })))
	);
	const range = $derived.by(() => {
		const dated = years.filter(({ year }) => year !== null);
		return yearRange(dated.at(-1)?.title ?? null, dated.at(0)?.title ?? null);
	});

	const isGrid = $derived(isCompact(withPapers));
	const decades = $derived(isGrid ? decadesOf(withPapers) : null);
</script>

<svelte:head>
	<title>{pageTitle(competition.shortName)}</title>
	<meta
		name="description"
		content="{competition.name}{range ? `, ${range}` : ''}: {all}, by year."
	/>
</svelte:head>

{#snippet cells(half: (Year | null)[])}
	<div class="grid grid-cols-5">
		{#each half as year, index (index)}
			<div>
				{#if year}<YearCell of={year} />{/if}
			</div>
		{/each}
	</div>
{/snippet}

<div class="container py-6 md:py-10">
	<Crumbs
		trail={[{ label: 'Contests', href: '/competitions' }, { label: competition.shortName }]}
	/>

	<div class="mt-4 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
		<div>
			<PageHeading
				title={competition.shortName}
				fullName={fullNameBelow(competition)}
				facts={[range, ...organizer]}
			/>
		</div>
		<Button href={searchHref({ filters: { competitions: [competition.slug] } })} variant="outline">
			{competition.problemCount === 1 ? 'The problem' : `All ${all}`}
		</Button>
	</div>

	{#if withPapers.length > 0}
		<h2 class="sr-only">Years</h2>
		<div class="mt-6 border-t border-foreground pt-1.5" data-testid="years">
			{#if decades}
				{#each decades as [first, second], index (index)}
					<!-- the newest years come first on a phone as well -->
					<div class="flex flex-col-reverse border-b sm:grid sm:grid-cols-2">
						{@render cells(first)}
						{@render cells(second)}
					</div>
				{/each}
			{:else if isGrid}
				<div class="grid grid-cols-5 sm:grid-cols-10">
					{#each withPapers as year (year.year)}<YearCell of={year} />{/each}
				</div>
			{:else}
				{#each withPapers as { year, title, own, papers } (year)}
					<div
						id={yearId(year)}
						class="grid scroll-mt-(--header-height) grid-cols-[4.75rem_1fr] border-b py-0.5 target:bg-muted lg:grid-cols-[7rem_1fr]"
					>
						<h3 class="tabular-nums">
							{#if own}
								<a href="/contest/{own.slug}" class="block py-1 underline-offset-4 hover:underline">
									{title}
								</a>
							{:else}
								<span class="block py-1 text-muted-foreground">{title}</span>
							{/if}
						</h3>
						<ul class="flex flex-wrap gap-x-6">
							{#each groupsOf(papers) as { label, papers: alike } (alike[0].contest.slug)}
								<li class="flex flex-wrap gap-x-4">
									{#if label}<span class="py-1 text-muted-foreground">{label}</span>{/if}
									{#each alike as { contest, name } (contest.slug)}
										<a
											href="/contest/{contest.slug}"
											aria-label={label ? contest.name : undefined}
											class="-mx-2 block px-2 py-1 underline-offset-4 hover:underline"
										>
											{name}
										</a>
									{/each}
								</li>
							{/each}
						</ul>
					</div>
				{/each}
			{/if}
		</div>
	{/if}

	{#if others.length > 0}
		<!-- of a year, and not known of which paper -->
		<h2 class="mt-8 text-sm text-muted-foreground">Other problems</h2>
		<ul class="mt-1 flex flex-wrap gap-x-5" data-testid="others">
			{#each others as { title, contest } (contest.slug)}
				<li>
					<a
						href="/contest/{contest.slug}"
						aria-label="Other problems of {contest.name}"
						class="block py-1 tabular-nums underline-offset-4 hover:underline"
					>
						{title || 'Undated'}
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</div>
