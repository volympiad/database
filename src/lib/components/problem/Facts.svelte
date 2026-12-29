<script lang="ts">
	import EstimatedDifficulty from '#lib/components/EstimatedDifficulty.svelte';
	import { answerTypeOf } from '#lib/catalogue/answer-types.ts';
	import { formatDifficulty } from '#lib/labels.ts';
	import type { ProblemDetail } from '#lib/vodb-model.ts';

	/**
	 * What one may be told of a problem before solving it: how hard it is, and that it asks for a proof. The
	 * other types stand at the answer; for its topics see `Topics`.
	 */
	let { problem, class: className }: { problem: ProblemDetail; class?: string } = $props();

	const proof = $derived(problem.answerType === 'proof' ? answerTypeOf(problem.answerType) : null);
</script>

{#if proof || problem.difficulty}
	<div class={['flex flex-wrap items-center gap-x-2', className]} data-testid="facts">
		{#if proof}<p>{proof.name}</p>{/if}
		{#if proof && problem.difficulty}<span aria-hidden="true">·</span>{/if}
		{#if problem.difficulty}
			<EstimatedDifficulty href="/about#difficulty">
				<p>Estimated difficulty {formatDifficulty(problem.difficulty)}</p>
			</EstimatedDifficulty>
		{/if}
	</div>
{/if}
