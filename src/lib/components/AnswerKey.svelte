<script lang="ts" module>
	/** The id of the key on the screen, which gets the focus when it is there. */
	export const ANSWER_KEY = 'answer-key';
</script>

<script lang="ts">
	import type { KeyLine } from '#lib/answer.ts';

	/**
	 * The answers of a list in one place. A page has it twice: on the screen where they were asked for, and
	 * `onPaper` at the end, on a sheet of its own that can be kept back.
	 */
	let { lines, onPaper = false }: { lines: KeyLine[]; onPaper?: boolean } = $props();
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (it takes the focus when it comes, and is no stop of the Tab key) -->
<section
	id={onPaper ? undefined : ANSWER_KEY}
	tabindex={onPaper ? undefined : -1}
	aria-label="Answers"
	class={onPaper
		? 'hidden break-before-page print:block'
		: 'scroll-mt-[calc(var(--header-height)+1rem)] print:hidden'}
	data-testid={onPaper ? 'printed-key' : 'answer-key'}
>
	<h2 class="title-section">Answers</h2>
	{#if lines.length > 0}
		<ol
			class="mt-2 grid grid-cols-[repeat(auto-fill,minmax(var(--cell),1fr))] gap-x-6 gap-y-1"
			style:--cell={lines.every(({ html }) => html.length <= 4) ? '4.5rem' : '11rem'}
		>
			{#each lines as { name, html }, index (index)}
				<li class="flex min-w-0 items-baseline gap-2">
					<span class="min-w-6 shrink-0 text-sm text-muted-foreground tabular-nums">{name}</span>
					<span class="min-w-0 overflow-x-auto font-math text-lg">{@html html}</span>
				</li>
			{/each}
		</ol>
	{:else}
		<p class="mt-1">No answers yet</p>
	{/if}
</section>
