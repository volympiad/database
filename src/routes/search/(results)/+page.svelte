<script lang="ts">
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { untrack } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as NativeSelect from '#lib/components/ui/native-select/index.js';
	import { SEARCH_FIELD } from '#lib/keys.ts';
	import { formatCount, plural, SORT_LABELS } from '#lib/labels.ts';
	import {
		activeFilterCount,
		defaultSort,
		PARAM,
		problemHref,
		searchHref,
		type Choice
	} from '#lib/search-params.ts';
	import { pageTitle, site } from '#lib/site.ts';
	import { DEFAULT_PAGE_SIZE, SORT_KEYS } from '#lib/vodb-model.ts';
	import { rememberResults } from '#lib/way-back.ts';
	import FilterPanel, { SEARCH_FORM } from './FilterPanel.svelte';
	import { missingYears } from './missing-years.ts';
	import NoResults from './NoResults.svelte';
	import Offers from './Offers.svelte';
	import Preview from './Preview.svelte';
	import ResultList from './ResultList.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// until the reader chooses, a wide screen shows the first problem and a narrow one the list alone
	const shown = $derived(data.chosen ?? data.first);
	/** On a narrow screen a chosen problem takes the place of the search it was found with. */
	const behind = $derived(data.chosen ? 'max-lg:hidden' : '');

	const chooseHref = (choice: Choice) =>
		searchHref({ filters: data.asked, cursor: data.cursor, choice });
	const listHref = $derived(searchHref({ filters: data.asked, cursor: data.cursor }));

	const isFiltered = $derived(activeFilterCount(data.filters) > 0);
	// "Best match" only exists while there is a query to match.
	const sorts = $derived(SORT_KEYS.filter((key) => key !== 'relevance' || data.filters.q));
	const isPaged = $derived(data.prevHref !== null || data.nextHref !== null);

	const missing = $derived(data.rows.length === 0 ? missingYears(data.filters, data.facets) : null);

	/** "21–40 of 727 problems"; on the first page the number of all says enough. */
	const place = $derived(
		data.cursor === null || data.total === null
			? ''
			: `${formatCount(data.start + 1)}–${formatCount(data.start + data.rows.length)} of `
	);

	beforeNavigate(({ from, to }) => {
		if (!from || !to) return;
		const problems = data.rows.map((row) => problemHref(row.slug, row.otherLanguage));
		rememberResults(from.url, to.url, problems);
	});

	/** Whoever comes to an empty search is going to type. Under a finger it would bring up the keyboard. */
	function startTyping() {
		if (!isFiltered && matchMedia('(pointer: fine)').matches) {
			document.getElementById(SEARCH_FIELD)?.focus({ preventScroll: true });
		}
	}

	/**
	 * At the end of the page the footer pushes the box of the chosen problem up under the header, with its
	 * title. The page then goes back by as much. The row that was clicked stays in view: it moves into the
	 * room the footer leaves. On a narrow screen `top` is `auto` and nothing happens.
	 */
	function keepTitleInView(box: HTMLElement) {
		const pushed = parseFloat(getComputedStyle(box).top) - box.getBoundingClientRect().top;
		if (data.chosen && pushed > 0) window.scrollBy({ top: -pushed, behavior: 'instant' });
	}
</script>

<svelte:head>
	<title>
		{pageTitle(data.chosen?.title ?? (data.asked.q ? `“${data.asked.q}”` : 'Search'))}
	</title>
	<meta name="description" content={site.description} />
	<meta name="robots" content="noindex, follow" />
</svelte:head>

<div class="container py-6 md:py-8" {@attach () => untrack(startTyping)}>
	<h1 class="sr-only">Search problems</h1>
	<div class={['print:hidden', behind]}>
		<FilterPanel
			asked={data.asked}
			filters={data.filters}
			facets={data.facets}
			total={data.total}
		/>
	</div>

	<div class="gap-x-12 lg:mt-7 lg:grid lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
		<section aria-labelledby="results" class={['min-w-0 max-lg:mt-6', behind]}>
			<h2 id="results" class="sr-only">Results</h2>
			<!-- where nothing is found of a year, the way to the contest is below -->
			<Offers near={missing ? [] : data.offers.near} others={data.offers.others} />
			{#if data.correction}
				<p class="mb-3 text-sm print:hidden" data-testid="correction">
					Did you mean <a href={data.correction.href} class="font-medium text-link">
						{data.correction.words}
					</a>?
					<span class="text-muted-foreground">{plural(data.correction.total, 'problem')}</span>
				</p>
			{/if}
			<div class="mb-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
				<!-- that there are none is said below in larger letters -->
				<p
					data-testid="result-count"
					aria-live="polite"
					class={['font-medium', data.rows.length === 0 && 'sr-only']}
				>
					{#if data.isClosest}
						No exact match. The closest:
					{:else}
						{data.total === null ? 'Results' : place + plural(data.total, 'problem')}
					{/if}
				</p>
				{#if data.rows.length > 0}
					<a href={data.printHref} class="text-link print:hidden">Print</a>
					<div class="ml-auto print:hidden">
						<label for="sort" class="sr-only">Sort</label>
						<!-- The default order is sent as an empty value, so that typing a query into a list
						     sorted "newest" gets "best match" and not an explicit sort=newest. -->
						{#key data.sort}
							<NativeSelect.Root
								id="sort"
								name={PARAM.sort}
								form={SEARCH_FORM}
								size="sm"
								onchange={({ currentTarget }) => currentTarget.form?.requestSubmit()}
							>
								{#each sorts as key (key)}
									<NativeSelect.Option
										value={key === defaultSort(data.filters) ? '' : key}
										selected={key === data.sort}
									>
										{SORT_LABELS[key]}
									</NativeSelect.Option>
								{/each}
							</NativeSelect.Root>
						{/key}
					</div>
				{:else if data.asked.sort}
					<!-- it stays chosen for when something is found again -->
					<input type="hidden" name={PARAM.sort} form={SEARCH_FORM} value={data.asked.sort} />
				{/if}
			</div>
			{#if data.rows.length === 0}
				<NoResults
					{missing}
					leftOut={data.leftOut}
					isUnknownContest={data.isUnknownContest}
					wider={data.wider}
					isCorrected={data.correction !== null}
					hasSeveralWords={/\S\s+\S/.test(data.filters.q ?? '')}
					hasFilters={activeFilterCount({ ...data.filters, q: undefined }) > 0}
				/>
			{:else}
				<ResultList rows={data.rows} shown={shown?.id} {chooseHref} />
				{#if isPaged}
					<nav class="mt-5 flex items-center justify-between print:hidden" aria-label="Pages">
						<Button
							href={data.prevHref ?? undefined}
							disabled={!data.prevHref}
							variant="outline"
							data-testid="prev-page"
						>
							<ChevronLeftIcon class="size-4" />
							Previous
						</Button>
						<!-- from the second page the button before it leads there -->
						{#if data.start > DEFAULT_PAGE_SIZE}
							<a href={data.firstHref} class="text-sm text-link">First page</a>
						{/if}
						<Button
							href={data.nextHref ?? undefined}
							disabled={!data.nextHref}
							variant="outline"
							data-testid="next-page"
						>
							Next
							<ChevronRightIcon class="size-4" />
						</Button>
					</nav>
				{/if}
			{/if}
		</section>

		{#if shown}
			<section
				aria-label="Selected problem"
				class={['min-w-0 print:hidden', !data.chosen && 'max-lg:hidden']}
			>
				{#if data.chosen}
					<a
						href={listHref}
						class="mb-5 inline-flex items-center gap-1.5 text-sm text-link lg:hidden"
					>
						<ArrowLeftIcon class="size-4" /> Back to results
					</a>
				{/if}
				<p class="sr-only" aria-live="polite">{data.chosen?.title}</p>
				{#key shown}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex (a box that scrolls has to take the focus) -->
					<div
						{@attach keepTitleInView}
						class="lg:sticky lg:top-[calc(var(--header-height)+1.75rem)] lg:max-h-[calc(100dvh-var(--header-height)-3.5rem)] lg:overflow-y-auto lg:border-l lg:pr-4 lg:pl-10"
						tabindex="0"
						role="group"
						aria-label={shown.title}
						data-testid="preview"
					>
						<Preview problem={shown} {chooseHref} />
					</div>
				{/key}
			</section>
		{/if}
	</div>
</div>
