<script lang="ts">
	import EyeIcon from '@lucide/svelte/icons/eye';
	import { tick } from 'svelte';
	import { applyAction, enhance, type SubmitFunction } from '$app/forms';
	import type { RevealedAnswer } from '#lib/answer.ts';
	import { Button } from '#lib/components/ui/button/index.js';
	import { languageToAsk, PARAM } from '#lib/search-params.ts';
	import type { ProblemDetail } from '#lib/vodb-model.ts';
	import AnswerHead from './AnswerHead.svelte';

	/**
	 * How a problem is answered, and a button that shows the answer, or a line that says we have none. A proof has
	 * none to show, and no such part. It keeps what it has fetched, so give every problem an `Answer` of its own
	 * (`{#key problem.id}`).
	 */
	let {
		problem,
		level,
		sent,
		class: className
	}: {
		problem: ProblemDetail;
		/** Of its heading: one below that of the problem's name. */
		level: 2 | 3;
		/** The answer when the page itself came with it, which it does without script. */
		sent?: RevealedAnswer | null;
		class?: string;
	} = $props();

	const id = $props.id();
	let fetched = $state.raw<RevealedAnswer | null>(null);
	let revealing = $state(false);
	let box = $state<HTMLElement>();

	const answer = $derived(fetched ?? sent);
	const language = $derived(languageToAsk(problem));
	// the page of the problem answers, wherever the button stands; without script it is shown again, in this language
	const action = $derived(
		`/problem/${problem.appearance.slug}?/reveal${language ? `&${PARAM.language}=${language}` : ''}`
	);

	const reveal: SubmitFunction<{ answer: RevealedAnswer | null }> = () => {
		revealing = true;
		return async ({ result }) => {
			revealing = false;
			if (result.type !== 'success') return applyAction(result);
			fetched = result.data?.answer ?? null;
			// the button that had the focus is gone
			await tick();
			box?.focus();
		};
	};
</script>

{#if problem.answerType !== 'proof'}
	<div class={[className, !answer && 'print:hidden']} data-testid="answer">
		<AnswerHead {id} type={problem.answerType} {level} />
		{#if answer}
			<div
				bind:this={box}
				tabindex="-1"
				role="group"
				aria-labelledby={id}
				class="mt-2 w-fit max-w-full overflow-x-auto border border-foreground px-4 py-2 font-math text-lg"
				data-testid="answer-value"
			>
				{#each answer.acceptedHtml as html, index (index)}
					{index > 0 ? ' or ' : ''}{@html html}
				{/each}
			</div>
			{#if answer.note}
				<p class="mt-2 text-sm text-muted-foreground">Note: {answer.note}.</p>
			{/if}
		{:else if problem.hasAnswer}
			<form method="POST" {action} class="mt-2" {@attach enhance(reveal)}>
				<Button type="submit" variant="outline" disabled={revealing}>
					<EyeIcon class="size-4" />
					Show answer
				</Button>
			</form>
		{:else}
			<p class="mt-1">No answer yet</p>
		{/if}
	</div>
{/if}
