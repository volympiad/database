<script lang="ts">
	import { tick, untrack } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { on } from 'svelte/events';
	import { GLANCE, search, type Choice, type Choices } from '#lib/choices.ts';
	import { formatCount } from '#lib/labels.ts';
	import SubjectMark from '#lib/components/SubjectMark.svelte';
	import { Input } from '#lib/components/ui/input/index.js';
	import { closeByHand } from './closes-itself.ts';
	import Menu from './Menu.svelte';

	/**
	 * Values from a list of five or of hundreds. Its boxes are plain fields of the form around it, so it opens and
	 * works without script, which adds the search and the closing.
	 */
	let {
		name,
		label,
		choices,
		chosen,
		clearHref,
		isSingle = false,
		isWide,
		opens
	}: {
		name: string;
		label: string;
		choices: Choices;
		/** What the page starts with; the boxes are the reader's afterwards. */
		chosen: readonly string[];
		/** The search without any of them. */
		clearHref: string;
		/** Takes one value at most. */
		isSingle?: boolean;
		/** See `Menu`. */
		isWide?: boolean;
		opens?: 'left' | 'right';
	} = $props();

	let typed = $state('');
	const isSearching = $derived(typed.trim() !== '');
	const { found, others } = $derived(search(choices.all, typed));

	let fields: HTMLFieldSetElement;
	let ticked = $state.raw(untrack(() => chosen));
	const titles = $derived(
		choices.all.filter(({ value }) => ticked.includes(value)).map(({ title }) => title)
	);
	const boxes = (selector: string) => [...fields.querySelectorAll<HTMLInputElement>(selector)];
	const readBoxes = () => (ticked = boxes(':checked').map(({ value }) => value));
	$effect(() => {
		// the boxes know best: some are ticked before the scripts run, and a new search ticks others
		void chosen;
		readBoxes();
	});

	const followsForm: Attachment<HTMLFieldSetElement> = ({ form }) => {
		if (!form) return;
		const stops = [
			// the event comes before the boxes are put back
			on(form, 'reset', () => void tick().then(readBoxes)),
			// a box somewhere else in the form may have cleared one here
			on(form, 'change', () => void tick().then(readBoxes))
		];
		return () => stops.forEach((stop) => stop());
	};

	function ontoggle({ currentTarget }: { currentTarget: HTMLDetailsElement }) {
		if (!currentTarget.open) typed = '';
		// the keyboard of a phone would hide the list
		else if (matchMedia('(pointer: fine)').matches) searchField?.focus();
	}

	let searchField = $state<HTMLInputElement | null>(null);
	function onSearchKey(event: KeyboardEvent) {
		if (event.key !== 'Enter' && event.key !== 'ArrowDown') return;
		event.preventDefault();
		const [first] = boxes('label:not([hidden]) > input');
		if (event.key === 'ArrowDown') first?.focus();
		else if (isSearching) first?.click();
	}

	/** One value ends the choosing. `detail` is 0 for a key: whoever goes by keys may want to look further. */
	function closeWhenChosen({
		target,
		detail,
		currentTarget
	}: MouseEvent & { currentTarget: Element }) {
		if (isSingle && detail > 0 && target instanceof HTMLInputElement) {
			closeByHand(currentTarget.closest('details')!);
		}
	}

	const STEP: Partial<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };
	/** The arrow keys go from box to box, and up from the first to the search. */
	function onListKey(event: KeyboardEvent) {
		const step = STEP[event.key];
		if (!step) return;
		event.preventDefault();
		const shown = boxes('label:not([hidden]) > input');
		const at = shown.findIndex((box) => box === document.activeElement);
		(at + step < 0 ? searchField : shown[at + step])?.focus();
	}
</script>

{#snippet option({ value, title, name: inFull, mark, count, depth = 0 }: Choice, isHidden: boolean)}
	<label
		hidden={isHidden}
		class="group/option flex cursor-pointer items-baseline gap-2 px-1.5 py-1 [&[hidden]]:hidden"
		style:margin-left={depth > 0 && !isSearching ? `${depth * 1.25}rem` : undefined}
	>
		<input
			type={isSingle ? 'radio' : 'checkbox'}
			class="shrink-0 translate-y-px accent-foreground"
			{name}
			{value}
			defaultChecked={chosen.includes(value)}
		/>
		{#if mark}<SubjectMark topic={mark} />{/if}
		<span
			class={[
				'underline-offset-4 group-hover/option:underline group-has-focus-visible/option:underline',
				inFull ? 'max-w-full shrink-0' : 'min-w-0'
			]}
		>
			{title}
		</span>
		{#if inFull}
			<span class="ml-auto truncate text-xs text-muted-foreground" aria-hidden="true">
				{inFull}
			</span>
		{/if}
		{#if count !== undefined}
			<span class="ml-auto text-xs text-muted-foreground tabular-nums" aria-hidden="true">
				{formatCount(count)}
			</span>
		{/if}
	</label>
{/snippet}

<Menu {label} chosen={titles.join(', ') || null} {clearHref} {isWide} {opens} {ontoggle}>
	{#if choices.all.length > GLANCE}
		<!-- `form=""`: a field of no form, which neither sends it nor empties it with a new search -->
		<div class="border-b p-2 noscript:hidden">
			<Input
				bind:ref={searchField}
				type="search"
				form=""
				placeholder="Type to find"
				aria-label="Find in {label.toLowerCase()}"
				autocomplete="off"
				bind:value={typed}
				onkeydown={onSearchKey}
			/>
			<p class="sr-only" role="status">{isSearching ? `${found.length} found` : ''}</p>
		</div>
	{/if}
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions (the keys are for the boxes in it) -->
	<fieldset
		bind:this={fields}
		class="max-h-80 min-w-0 overflow-y-auto p-2"
		aria-label={label}
		onkeydown={onListKey}
		onclick={closeWhenChosen}
		{@attach followsForm}
	>
		<!-- what is not found stays in the form, since it may be ticked -->
		{#each [...found, ...others] as choice, index (choice.value)}
			{const heading = $derived(isSearching ? undefined : choices.headings.get(index))}
			{#if heading}
				<p
					class="flex items-center gap-1.5 px-1.5 pt-3 pb-1 text-xs text-muted-foreground first:pt-0"
				>
					{#if heading.topic}<SubjectMark topic={heading.topic} />{/if}
					{heading.title}
				</p>
			{/if}
			{@render option(choice, index >= found.length)}
		{/each}
		{#if found.length === 0}
			<p class="px-1.5 py-1 text-muted-foreground">No match</p>
		{/if}
	</fieldset>
</Menu>
