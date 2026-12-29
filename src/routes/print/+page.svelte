<script lang="ts">
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import XIcon from '@lucide/svelte/icons/x';
	import { SvelteSet } from 'svelte/reactivity';
	import AnswerKey from '#lib/components/AnswerKey.svelte';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import PrintButton from '#lib/components/PrintButton.svelte';
	import ScriptButton from '#lib/components/ScriptButton.svelte';
	import ShowAnswers from '#lib/components/ShowAnswers.svelte';
	import Statement from '#lib/components/Statement.svelte';
	import { distinctCredits } from '#lib/credit.ts';
	import { plural, unbroken } from '#lib/labels.ts';
	import { pageTitle } from '#lib/site.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** The ids of problems the reader does not want on the sheet. */
	const leftOut = new SvelteSet<string>();
	const problems = $derived(data.problems.filter(({ id }) => !leftOut.has(id)));
	const credits = $derived(distinctCredits(problems.map(({ attribution }) => attribution)));

	const mayHaveAnswers = $derived(
		problems.some(({ answerType }) => answerType && answerType !== 'proof')
	);
	/** The answers came with the places in the whole list. */
	const key = $derived(
		form?.key.flatMap(({ name, html }) => {
			const place = problems.indexOf(data.problems[Number(name) - 1]);
			return place === -1 ? [] : { name: String(place + 1), html };
		})
	);
</script>

<svelte:head>
	<title>{pageTitle(data.name)}</title>
	<meta name="robots" content="noindex, follow" />
</svelte:head>

<div class="container py-6 md:py-10 print:p-0">
	<p class="mb-4 text-sm print:hidden">
		<a href={data.listHref} class="inline-flex items-center gap-1.5 text-link">
			<ArrowLeftIcon class="size-4" /> Back to results
		</a>
	</p>
	<PageHeading
		title={data.name}
		facts={[
			problems.length < data.total
				? `${problems.length} of ${plural(data.total, 'problem')}`
				: plural(data.total, 'problem')
		]}
	/>
	<div class="mt-5 flex flex-wrap items-center gap-2 text-sm print:hidden">
		<PrintButton />
		{#if mayHaveAnswers}<ShowAnswers isShown={Boolean(key)} address={data.address} />{/if}
		{#if data.sizes.length > 0}
			<nav class="flex gap-4 max-sm:w-full max-sm:pt-1 sm:ml-2" aria-label="Number of problems">
				{#each data.sizes as { name, href, isCurrent } (name)}
					{#if isCurrent}
						<span aria-current="page" class="font-medium">{name}</span>
					{:else}
						<a {href} class="text-link">{name}</a>
					{/if}
				{/each}
			</nav>
		{/if}
		{#if leftOut.size > 0}
			<button type="button" class="text-link sm:ml-2" onclick={() => leftOut.clear()}>
				Put back {leftOut.size}
			</button>
		{/if}
	</div>
	{#if key}<div class="mt-6 max-w-[46rem]"><AnswerKey lines={key} /></div>{/if}

	<ol
		class="mt-8 max-w-[46rem] divide-y border-y border-t-foreground print:mt-4 print:max-w-none print:divide-y-0 print:border-0"
		data-testid="sheet"
	>
		{#each problems as problem, index (problem.id)}
			<li
				class="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-1 py-6 print:break-inside-avoid print:py-3"
			>
				<span class="font-bold tabular-nums" aria-hidden="true">{index + 1}.</span>
				<div>
					<div class="mb-2 flex items-start justify-between gap-4">
						<h2 class="text-sm leading-6 text-muted-foreground">{unbroken(problem.title)}</h2>
						<ScriptButton
							variant="ghost"
							size="icon-sm"
							class="-my-1 print:hidden"
							aria-label="Leave out {problem.title}"
							title="Leave out"
							onclick={() => leftOut.add(problem.id)}
						>
							<XIcon />
						</ScriptButton>
					</div>
					<Statement html={problem.statementHtml!} language={problem.statementLanguage} />
				</div>
			</li>
		{/each}
	</ol>
	{#if credits.length > 0}
		<!-- the texts go nowhere without their credit -->
		<p class="mt-6 max-w-[46rem] text-xs text-muted-foreground" data-testid="print-credit">
			{credits.join(' ')}
		</p>
	{/if}
	{#if key}<AnswerKey lines={key} onPaper />{/if}
</div>
