<script lang="ts">
	import SearchIcon from '@lucide/svelte/icons/search';
	import { goto } from '$app/navigation';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { SEARCH_FIELD } from '#lib/keys.ts';
	import { MAX_QUERY_LENGTH, PARAM } from '#lib/search-params.ts';
	import { Suggestions } from '#lib/suggestions.svelte.ts';
	import type { Suggestion } from '#lib/vodb-model.ts';

	/**
	 * The search field, one to a page. It belongs into a GET form that leads to /search. While one types it
	 * suggests contests and topics, as a combo box does; Enter searches for what is typed unless the arrow keys
	 * have gone to one of them. Without script it is a plain field.
	 */
	let {
		value = '',
		place = 'page'
	}: {
		/** What the field starts with. */
		value?: string;
		/** `panel`: white paper on the colored panel of the front page. `header`: small, and without a button. */
		place?: 'page' | 'panel' | 'header';
	} = $props();

	const KIND: Record<Suggestion['kind'], string> = {
		competition: 'Contest',
		paper: 'Contest',
		topic: 'Topic',
		words: 'Words'
	};
	/** The browser keeps room for its button that empties the field, also while there is nothing in it. */
	const HINT =
		'max-[22rem]:placeholder:text-sm [&:placeholder-shown::-webkit-search-cancel-button]:hidden';
	const LOOKS = {
		page: 'h-11 border-r-0 pr-1 pl-9 sm:pr-2 sm:pl-10 md:text-base',
		panel: 'h-13 border-2 border-r-0 bg-transparent pr-1 pl-9 sm:pr-2 sm:pl-10 md:text-base',
		// the hint of the key stands at the right until one types
		header: 'pr-8 pl-8 focus:pr-1.5'
	};

	const id = $props.id();
	const suggestions = new Suggestions();
	const isOpen = $derived(suggestions.items.length > 0);

	let field = $state<HTMLInputElement | null>(null);
	/** Set once script runs: only then is it a combo box. */
	let hasScript = $state(false);
	$effect(() => {
		hasScript = true;
		const form = field?.form;
		const close = () => suggestions.close();
		form?.addEventListener('submit', close);
		return () => {
			form?.removeEventListener('submit', close);
			close();
		};
	});

	function choose({ href }: Suggestion) {
		suggestions.close();
		// what was typed has done its work: it is not sent along with the next filter
		field?.form?.reset();
		void goto(href, { reset: false });
	}

	function onkeydown(event: KeyboardEvent) {
		if (!isOpen || event.isComposing) return;
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			suggestions.move(event.key === 'ArrowDown' ? 1 : -1);
		} else if (event.key === 'Escape') {
			suggestions.close();
		} else if (event.key === 'Enter' && suggestions.chosen) {
			choose(suggestions.chosen);
		} else {
			return;
		}
		event.preventDefault();
	}
</script>

<div class="relative flex">
	<label for={SEARCH_FIELD} class="sr-only">Search for</label>
	<div class={['group/field relative min-w-0 flex-1', place === 'panel' && 'panel-field']}>
		<SearchIcon
			class={[
				'pointer-events-none absolute top-1/2 left-2.5 z-10 -translate-y-1/2 text-muted-foreground',
				place === 'header' ? 'size-4' : 'size-5 sm:left-3'
			]}
		/>
		<Input
			bind:ref={field}
			id={SEARCH_FIELD}
			name={PARAM.q}
			type="search"
			placeholder="Contest, topic, or words"
			maxlength={MAX_QUERY_LENGTH}
			defaultValue={value}
			autocomplete="off"
			role={hasScript ? 'combobox' : undefined}
			aria-autocomplete={hasScript ? 'list' : undefined}
			aria-expanded={hasScript ? isOpen : undefined}
			aria-controls={isOpen ? `${id}-list` : undefined}
			aria-activedescendant={suggestions.active === -1 ? undefined : `${id}-${suggestions.active}`}
			aria-keyshortcuts="/"
			oninput={() => field?.form && suggestions.ask(field.form)}
			onblur={() => suggestions.close()}
			{onkeydown}
			class={['focus-visible:relative', HINT, LOOKS[place]]}
		/>
		{#if place === 'header'}
			<kbd
				class="pointer-events-none absolute top-1/2 right-2 key -translate-y-1/2 group-focus-within/field:hidden"
				aria-hidden="true"
			>
				/
			</kbd>
		{/if}
	</div>
	{#if place !== 'header'}
		<Button
			id="search"
			type="submit"
			class={['text-base', place === 'panel' ? 'h-13 px-4 sm:px-8' : 'h-11 px-3.5 sm:px-5']}
		>
			Search
		</Button>
	{/if}
	{#if isOpen}
		<!-- the field keeps the focus, so a press on the list must not take it away -->
		<ul
			id="{id}-list"
			role="listbox"
			aria-label="Suggestions"
			class={[
				'absolute top-full right-0 z-30 mt-1 border border-foreground bg-popover py-1 text-sm text-popover-foreground shadow-md',
				place === 'header' ? 'w-[26rem]' : 'left-0'
			]}
			onpointerdown={(event) => event.preventDefault()}
		>
			{#each suggestions.items as suggestion, index (suggestion.href)}
				<!-- svelte-ignore a11y_click_events_have_key_events (the keys are on the field) -->
				<li
					id="{id}-{index}"
					role="option"
					aria-selected={index === suggestions.active}
					class="group flex cursor-pointer items-baseline gap-3 border-l-3 border-transparent px-3 py-1.5 aria-selected:border-foreground"
					onclick={() => choose(suggestion)}
				>
					<span class="min-w-0 sm:truncate">
						<span class="font-medium underline-offset-4 group-hover:underline">
							{suggestion.name}
						</span>
						{#if suggestion.detail}
							<span class="text-muted-foreground max-sm:block sm:ml-1">{suggestion.detail}</span>
						{/if}
					</span>
					<span class="ml-auto shrink-0 text-xs text-muted-foreground">
						{KIND[suggestion.kind]}
					</span>
				</li>
			{/each}
		</ul>
	{/if}
	<p class="sr-only" role="status">
		{isOpen ? `${suggestions.items.length} suggestions` : ''}
	</p>
</div>
