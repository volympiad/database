<script lang="ts">
	import { answerLine, answerTypeOf, type StoredAnswerType } from '#lib/catalogue/answer-types.ts';

	/** What stands above every answer: the heading, and below it what kind of answer it is, where that is known. */
	let {
		id,
		type,
		level
	}: {
		id: string;
		type: StoredAnswerType | null;
		/** Of the heading: one below that of the problem's name. */
		level: 2 | 3;
	} = $props();

	const info = $derived(answerTypeOf(type));
</script>

<svelte:element this={`h${level}`} {id} class="title-section">Answer</svelte:element>
{#if info}
	<p class="text-sm text-muted-foreground" data-testid="answer-type">{answerLine(info)}</p>
{/if}
