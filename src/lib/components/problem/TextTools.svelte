<script lang="ts">
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import CopyLatex from '#lib/components/CopyLatex.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { judgeHref } from '#lib/judge.ts';
	import { reportHref } from '#lib/report.ts';
	import type { ProblemDetail } from '#lib/vodb-model.ts';

	/** What one can do with a problem: solve it, take its text along, or tell us what is wrong with it. */
	let { problem }: { problem: ProblemDetail } = $props();

	const latex = $derived(`/latex/${problem.statementLanguage}/${problem.appearance.slug}`);
</script>

<div class="flex flex-wrap items-center gap-2 print:hidden">
	{#if problem.statementHtml}
		<Button href={judgeHref(problem)} variant="outline">Solve on Judge</Button>
		{#key latex}<CopyLatex address={latex} />{/key}
	{/if}
	{#if problem.solutionLink}
		<Button
			href={problem.solutionLink.url}
			target="_blank"
			rel="external noopener noreferrer"
			variant="outline"
		>
			{problem.solutionLink.label}
			<ExternalLinkIcon class="size-4" aria-hidden="true" />
		</Button>
	{/if}
	<Button
		href={reportHref(problem)}
		target="_blank"
		rel="noreferrer"
		variant="ghost"
		class="px-0 sm:ml-1.5"
	>
		Report a mistake
	</Button>
</div>
