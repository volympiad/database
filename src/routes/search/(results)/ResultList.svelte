<script lang="ts">
	import { goto } from '$app/navigation';
	import { directionOf, formatDifficulty, unbroken } from '#lib/labels.ts';
	import { problemHref, type Choice } from '#lib/search-params.ts';
	import type { ResultRow } from './result-row.ts';

	/**
	 * The problems found, a compact row for each. Its name is a link twice, and the width of the window
	 * decides which one there is: beside the list the chosen problem is shown on this page, on a narrow
	 * screen it is opened on its own.
	 */
	let {
		rows,
		shown,
		chooseHref
	}: {
		rows: ResultRow[];
		/** The id of the problem beside the list. */
		shown: string | undefined;
		/** The address of this list with a problem chosen. */
		chooseHref: (choice: Choice) => string;
	} = $props();

	const STEP: Partial<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };
	/** In milliseconds. Who goes down the list with a key held passes problems by without loading them. */
	const PAUSE = 250;

	/** Without the arrow keys, which need script, every name has to be a stop of the Tab key. */
	let hasArrowKeys = $state(false);
	/** The row the reader was in last. */
	let visited = $state<string>();
	let timer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		hasArrowKeys = true;
		return () => clearTimeout(timer);
	});

	/** The one row that Tab leads to, and past which it leads out of the list. */
	const stop = $derived(
		[visited, shown].find((id) => rows.some((row) => row.id === id)) ?? rows.at(0)?.id
	);
	const tabindexOf = (row: ResultRow) => (hasArrowKeys && row.id !== stop ? -1 : undefined);

	/** The arrow keys go from name to name, and the problem beside the list follows them. */
	function onkeydown(event: KeyboardEvent & { currentTarget: HTMLOListElement }) {
		const step = STEP[event.key];
		if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
		const names = [...event.currentTarget.querySelectorAll('a')].filter(
			(link) => link.offsetParent !== null
		);
		const next = names[names.findIndex((link) => link === document.activeElement) + step];
		if (!next) return;
		event.preventDefault();
		next.focus();
		clearTimeout(timer);
		if ('beside' in next.dataset) {
			// in place of the last address, so that Back leads to where the reader came from
			const show = () => goto(next.href, { replace: true, reset: false });
			timer = setTimeout(show, PAUSE);
		}
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions (the keys are for the links in it) -->
<ol
	class="border-t border-foreground"
	data-testid="results"
	{onkeydown}
	onclick={() => clearTimeout(timer)}
>
	{#each rows as row (row.id)}
		<li
			class="relative isolate border-b py-2.5 before:absolute before:-inset-x-2 before:inset-y-0 before:-z-10 before:border-l-3 before:border-transparent lg:has-aria-current:before:border-foreground lg:has-aria-current:before:bg-muted"
			data-testid="result"
			onfocusin={() => (visited = row.id)}
		>
			<div class="flex items-baseline justify-between gap-x-4">
				<h3 class="text-[0.9375rem] leading-snug font-medium text-pretty">
					<a
						href={problemHref(row.slug, row.otherLanguage)}
						tabindex={tabindexOf(row)}
						class="underline-offset-4 after:absolute after:inset-0 hover:underline lg:hidden"
					>
						{unbroken(row.title)}
					</a>
					<a
						href={chooseHref({ slug: row.slug, language: row.otherLanguage })}
						tabindex={tabindexOf(row)}
						aria-current={row.id === shown ? 'true' : undefined}
						data-beside
						data-sveltekit-reset="false"
						class="underline-offset-4 after:absolute after:inset-0 hover:underline max-lg:hidden"
					>
						{unbroken(row.title)}
					</a>
				</h3>
				<p class="shrink-0 text-sm text-muted-foreground" data-testid="facts">
					{#if row.answerType}<span class="max-sm:hidden">{row.answerType}</span>{/if}
					{#if row.difficulty}
						<span
							class="ml-2 inline-block min-w-6 text-right tabular-nums"
							title="Estimated difficulty"
						>
							<span class="sr-only">Difficulty</span>
							{formatDifficulty(row.difficulty)}
						</span>
					{/if}
				</p>
			</div>
			{#if row.excerptHtml}
				<p
					class="vo-excerpt mt-1 line-clamp-2 font-math leading-snug"
					lang={row.language}
					dir={row.language ? directionOf(row.language) : undefined}
					data-testid="excerpt"
				>
					{@html row.excerptHtml}
				</p>
			{:else if row.excerptHtml === null}
				<p class="mt-1 text-sm text-muted-foreground">Text not available here</p>
			{/if}
		</li>
	{/each}
</ol>
