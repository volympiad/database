<script lang="ts">
	import BackToResults from '#lib/components/BackToResults.svelte';
	import Crumbs from '#lib/components/Crumbs.svelte';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import StepLinks from '#lib/components/StepLinks.svelte';
	import Answer from '#lib/components/problem/Answer.svelte';
	import Appearances from '#lib/components/problem/Appearances.svelte';
	import Credit from '#lib/components/problem/Credit.svelte';
	import Facts from '#lib/components/problem/Facts.svelte';
	import Text from '#lib/components/problem/Text.svelte';
	import TextTools from '#lib/components/problem/TextTools.svelte';
	import Topics from '#lib/components/problem/Topics.svelte';
	import { editionLabel, problemLabel, unbroken } from '#lib/labels.ts';
	import { contestHref, languageToAsk, PARAM, problemHref } from '#lib/search-params.ts';
	import { pageTitle, site } from '#lib/site.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const problem = $derived(data.problem);
	const appearance = $derived(problem.appearance);
	const contest = $derived(appearance.contest);
	// an answer fetched for another problem must never show up here
	const sent = $derived(form?.problemId === problem.id ? form.answer : undefined);
	/** The language it is read in, where that is not the usual one; the rest of the paper keeps it. */
	const language = $derived(languageToAsk(problem));
	/** Its neighbor in the paper, which may have no number. */
	const stepTo = (to: typeof problem.next, otherwise: string) =>
		to && {
			href: problemHref(to.slug, language),
			text: to.label ? problemLabel(to.label) : otherwise
		};
</script>

<svelte:head>
	<title>{pageTitle(problem.title)}</title>
	<link rel="canonical" href="{site.url}/problem/{problem.slug}" />
</svelte:head>

<BackToResults class="container -mb-2 pt-4 md:-mb-4 md:pt-6 print:hidden" />

<div
	class="container grid gap-x-16 gap-y-8 py-6 md:py-10 lg:grid-cols-[minmax(0,46rem)_18rem] lg:justify-between print:block print:p-0"
>
	<div
		class="-mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 lg:col-span-2 print:hidden"
	>
		<Crumbs
			trail={[
				{ label: 'Contests', href: '/competitions' },
				{
					label: appearance.competition.shortName,
					href: `/competition/${appearance.competition.slug}`
				},
				...(contest
					? [
							{
								label: editionLabel(contest),
								href: contestHref(contest.slug, language)
							}
						]
					: []),
				{ label: appearance.label === null ? 'Problem' : problemLabel(appearance.label) }
			]}
		/>
		{#if problem.previous || problem.next}
			<StepLinks
				label="Problems in this contest"
				previous={stepTo(problem.previous, 'Previous')}
				next={stepTo(problem.next, 'Next')}
				withKeys
			/>
		{/if}
	</div>

	<article class="min-w-0">
		<PageHeading title={unbroken(problem.title)} />
		<Facts {problem} class="mt-3" />

		<div class="mt-8">
			<Text
				{problem}
				languageHref={(language) => `?${PARAM.language}=${language}`}
				class="md:text-[1.25rem]"
			/>
		</div>

		{#key problem.id}
			<Answer {problem} level={2} {sent} class="mt-8" />
		{/key}

		<div class="mt-8"><TextTools {problem} /></div>
	</article>

	<!-- on a small screen it stands above the credit -->
	<aside
		class="space-y-6 lg:row-span-2 lg:mt-4 lg:border-t lg:border-foreground lg:pt-3 lg:empty:hidden print:hidden"
	>
		{#key problem.id}
			<Appearances {problem} id="appearances" level={2} />
			<Topics {problem} />
		{/key}
	</aside>

	<div class="border-t pt-4 print:mt-8"><Credit {problem} /></div>
</div>
