<script lang="ts">
	import { creditParts } from '#lib/credit.ts';
	import type { ProblemDetail } from '#lib/vodb-model.ts';

	/** Whose problem it is, where its text comes from and under which licences. */
	let { problem }: { problem: ProblemDetail } = $props();

	const parts = $derived(creditParts(problem.provenance));
</script>

{#snippet link(href: string, text: string)}
	<a {href} target="_blank" rel="noreferrer" class="underline underline-offset-4">{text}</a>
{/snippet}

<p class="text-xs leading-relaxed text-muted-foreground" data-testid="attribution">
	{#each parts as { text, href }, index (index)}{#if href}{@render link(
				href,
				text
			)}{:else}{text}{/if}{/each}
	<span class="print:hidden">
		{#if problem.provenance.sourceUrl}
			{@render link(problem.provenance.sourceUrl, 'See the source')}.
		{/if}
		<a href="/rights" class="underline underline-offset-4">Rights and corrections</a>
	</span>
</p>
