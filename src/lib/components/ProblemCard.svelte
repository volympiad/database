<script lang="ts">
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import { answerTypeOf } from '#lib/catalogue/answer-types.ts';
	import { formatDifficulty, problemLabel, titleWithin, unbroken } from '#lib/labels.ts';
	import { languageToAsk, problemHref } from '#lib/search-params.ts';
	import type { ProblemSummary } from '#lib/vodb-model.ts';
	import { cn } from '#lib/utils.js';
	import Statement from './Statement.svelte';

	/** A problem in a list, in full. Its subject is not there: it is a hint. */
	let {
		problem,
		inPaper = false,
		number,
		sharedCredit = null,
		hasType = true,
		isIndexed = false,
		class: className
	}: {
		problem: ProblemSummary;
		/** On the page of its paper: its heading need not name the paper. */
		inPaper?: boolean;
		/** Its number in that paper, where the title does not know it. */
		number?: string;
		/** What the page says once for all of its problems; the card gives only a credit that differs. */
		sharedCredit?: string | null;
		/** Whether to name the type of its answer, which is no news where all of the list have the same. */
		hasType?: boolean;
		/** On a wide screen its difficulty is in an index beside the list. */
		isIndexed?: boolean;
		class?: string;
	} = $props();

	const appearance = $derived(problem.appearance);
	const type = $derived(hasType ? answerTypeOf(problem.answerType)?.name : undefined);
	const paper = $derived(appearance.contest?.name ?? '');
	/** What the title says beyond the name of the paper, "Problem 7"; empty when it says nothing. */
	const ownTitle = $derived.by(() => {
		if (!inPaper) return problem.title;
		return number ? problemLabel(number) : titleWithin(paper, problem.title);
	});
	// the page of the problem opens in the text the card shows
	const href = $derived(problemHref(appearance.slug, languageToAsk(problem)));
</script>

<article class={cn('flex flex-col gap-3', className)} data-testid="problem-card">
	<div class="flex flex-wrap items-baseline justify-between gap-x-4">
		<!-- a sheet has nothing to open, and nothing to call it by -->
		<h3 class={['title-item', !ownTitle && 'print:hidden']}>
			<a {href} class="underline-offset-4 hover:underline">
				{#if inPaper}<span class="sr-only">{paper}</span>{/if}
				{unbroken(ownTitle || 'Problem')}
			</a>
		</h3>
		<p class={['text-sm text-muted-foreground', inPaper && 'print:hidden']} data-testid="facts">
			{#if type}<span>{type}</span>{/if}
			{#if problem.difficulty}
				<span class={isIndexed ? 'lg:hidden' : ''}>
					{type ? '· ' : ''}Difficulty {formatDifficulty(problem.difficulty)}
				</span>
			{/if}
		</p>
	</div>
	{#if problem.statementHtml}
		<Statement html={problem.statementHtml} language={problem.statementLanguage} />
		{#if problem.attribution && problem.attribution !== sharedCredit}
			<p
				class={['mt-auto text-xs text-muted-foreground', inPaper && 'print:hidden']}
				data-testid="credit"
			>
				{problem.attribution}
			</p>
		{/if}
	{:else}
		<p class="text-muted-foreground">
			Text not available here.
			{#if appearance.sourceUrl}
				<a
					href={appearance.sourceUrl}
					target="_blank"
					rel="noreferrer"
					class="inline-flex items-center gap-1 text-link"
				>
					Read it at the source <ExternalLinkIcon class="size-3" />
				</a>
			{/if}
		</p>
	{/if}
</article>
