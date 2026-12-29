<script lang="ts">
	import AnswerKey from '#lib/components/AnswerKey.svelte';
	import CopyLatex from '#lib/components/CopyLatex.svelte';
	import Crumbs from '#lib/components/Crumbs.svelte';
	import PrintButton from '#lib/components/PrintButton.svelte';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import ShowAnswers from '#lib/components/ShowAnswers.svelte';
	import StepLinks from '#lib/components/StepLinks.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { answerTypeOf } from '#lib/catalogue/answer-types.ts';
	import { distinctCredits } from '#lib/credit.ts';
	import { editionLabel, formatDate, paperSize, titleWithin } from '#lib/labels.ts';
	import { contestHref, languageToAsk } from '#lib/search-params.ts';
	import { links, pageTitle } from '#lib/site.ts';
	import { timeText } from '#lib/times.ts';
	import type { ContestRef, ProblemSummary } from '#lib/vodb-model.ts';
	import { canBeMock, inOrder, sharedCredit, soleNumbers } from './entries.ts';
	import OtherPapers from './OtherPapers.svelte';
	import PaperIndex from './PaperIndex.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const contest = $derived(data.contest);
	const title = $derived(contest.isPaper ? contest.name : `Other problems of ${contest.name}`);

	/** The language it is read in, where that is not the usual one; the papers around keep it. */
	const language = $derived(
		contest.entries.flatMap(({ problem }) => languageToAsk(problem) ?? []).at(0)
	);
	/** The paper before or after: the name of the contest is above. */
	const stepTo = (paper: ContestRef | null) =>
		paper && {
			href: contestHref(paper.slug, language),
			text: editionLabel(paper) || paper.name,
			name: paper.name
		};
	const steps = $derived({ previous: stepTo(contest.previous), next: stepTo(contest.next) });
	const hasSteps = $derived(Boolean(contest.previous || contest.next));

	const { numbered, unnumbered } = $derived(inOrder(contest));
	/** One looks for a number in a long paper. */
	const isLong = $derived(numbered.length > 10);
	/** Bars that are all as long, or missing, would help nobody to choose. */
	const hasIndex = $derived(
		new Set(numbered.flatMap(({ problem }) => problem.difficulty ?? [])).size > 1
	);
	const numbers = $derived(soleNumbers(contest.entries));
	/** On paper one speaks of "the third problem": where none has a number or a name, a sheet counts them. */
	const isCounted = $derived(
		numbers.size === 0 &&
			contest.entries.every(
				({ label, problem }) => label === null && !titleWithin(contest.name, problem.title)
			)
	);

	const shown = $derived(
		contest.entries.flatMap(({ problem }) => (problem.statementHtml ? problem : []))
	);
	const credits = $derived(distinctCredits(shown.map(({ attribution }) => attribution)));
	const shared = $derived(sharedCredit(shown.map(({ attribution }) => attribution)));

	const types = $derived(
		new Set(contest.entries.map(({ problem }) => answerTypeOf(problem.answerType)?.name))
	);
	const hasAnswers = $derived(numbered.some(({ hasAnswer }) => hasAnswer));
	const address = $derived(contestHref(contest.slug, language));
	const latex = $derived(`/latex${address}`);
	const key = $derived(form?.key);
</script>

<svelte:head>
	<title>{pageTitle(title)}</title>
</svelte:head>

{#snippet card(problem: ProblemSummary, isIndexed = false)}
	<ProblemCard
		{problem}
		inPaper
		number={numbers.get(problem.id)}
		sharedCredit={shared}
		hasType={types.size > 1}
		{isIndexed}
	/>
{/snippet}

<div class="container page-frame py-6 md:py-10 print:block print:p-0">
	<div class="lg:col-span-2">
		<div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
			<Crumbs
				trail={[
					{ label: 'Contests', href: '/competitions' },
					{
						label: contest.competition.shortName,
						href: `/competition/${contest.competition.slug}`
					},
					{ label: editionLabel(contest) }
				]}
			/>
			{#if hasSteps}
				<StepLinks label="Other years" {...steps} />
			{/if}
		</div>
		<div class="mt-4 print:mt-0">
			<PageHeading
				{title}
				facts={[paperSize(contest), timeText(contest), contest.date && formatDate(contest.date)]}
			/>
			<OtherPapers {contest} {language} />
		</div>
		<div class="mt-5 flex flex-wrap gap-2 print:hidden">
			<PrintButton />
			{#if shown.length > 0}
				{#key latex}<CopyLatex address={latex} />{/key}
			{/if}
			{#if hasAnswers}
				<ShowAnswers isShown={Boolean(key)} {address} />
			{/if}
			{#if canBeMock(contest) && shown.length > 0}
				<Button href="{links.judge}/mocks/new?paper={contest.id}" variant="outline">
					Start mock on Judge
				</Button>
			{/if}
		</div>
		{#if key}<div class="mt-6"><AnswerKey lines={key} /></div>{/if}
	</div>

	<div class="-mt-6 min-w-0 print:mt-6">
		{#if numbered.length > 0}
			<h2 class="sr-only">Problems</h2>
			{#if isLong}
				<nav aria-label="Problems" class={['mb-4 text-sm', hasIndex && 'lg:hidden']}>
					<ol class="flex flex-wrap gap-x-1">
						{#each numbered as { label, problem } (problem.id)}
							<li>
								<a
									href="#{problem.appearance.slug}"
									class="block min-w-7 px-1 py-1 text-center text-muted-foreground tabular-nums underline-offset-4 hover:text-foreground hover:underline"
								>
									{label}
								</a>
							</li>
						{/each}
					</ol>
				</nav>
			{/if}
			<ol
				class="divide-y border-y border-t-foreground print:divide-y-0 print:border-0"
				data-testid="paper"
			>
				{#each numbered as { problem } (problem.id)}
					<li
						class="min-w-0 scroll-mt-[var(--header-height)] py-6 print:break-inside-avoid print:py-3"
						id={problem.appearance.slug}
					>
						{@render card(problem, hasIndex)}
					</li>
				{/each}
			</ol>
		{/if}

		{#if unnumbered.length > 0}
			<h2 class={numbered.length > 0 ? 'mt-12 mb-4 title-section' : 'sr-only'}>Other problems</h2>
			<ul
				class={[
					'divide-y border-y border-t-foreground print:divide-y-0 print:border-0',
					isCounted && 'counted-in-print'
				]}
				data-testid="unnumbered"
			>
				{#each unnumbered as { problem } (problem.id)}
					<li class="min-w-0 py-6 print:break-inside-avoid print:py-3">
						{@render card(problem)}
					</li>
				{/each}
			</ul>
		{/if}

		{#if shared}
			<p class="mt-4 text-xs text-muted-foreground print:hidden" data-testid="shared-credit">
				{shared}
			</p>
		{/if}
		<!-- the texts go nowhere without their credit, and a sheet says each once -->
		<p class="mt-6 hidden text-xs print:block" data-testid="print-credit">
			{isCounted ? 'Numbers added for printing.' : ''}
			{credits.join(' ')}
		</p>
		{#if key}<AnswerKey lines={key} onPaper />{/if}

		{#if hasSteps}
			<div class="mt-8">
				<StepLinks label="Other years, after the problems" {...steps} isWide />
			</div>
		{/if}
	</div>

	{#if hasIndex}
		<!-- on a small screen each problem says it itself -->
		<aside class="-mt-6 max-lg:hidden print:hidden" data-testid="paper-index">
			<PaperIndex entries={numbered} />
		</aside>
	{/if}
</div>
