<script lang="ts" module>
	/** The id of the form, for the field of it that stands beside the results: their order. */
	export const SEARCH_FORM = 'search-form';
</script>

<script lang="ts">
	import SlidersIcon from '@lucide/svelte/icons/sliders-horizontal';
	import type { Attachment } from 'svelte/attachments';
	import { on } from 'svelte/events';
	import { changedHref, topicSwitch } from '#lib/active-filters.ts';
	import { isSameSearch } from '#lib/asked-search.ts';
	import { competitionChoices, topicChoices, type Choice, type Choices } from '#lib/choices.ts';
	import Picker from '#lib/components/Picker.svelte';
	import SearchField from '#lib/components/SearchField.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { answerKindName, languageName, plural } from '#lib/labels.ts';
	import { activeFilterCount, EVERY_TOPIC, PARAM, serializeSearch } from '#lib/search-params.ts';
	import {
		DIFFICULTY_MAX,
		DIFFICULTY_MIN,
		type Facets,
		type ProblemFilters
	} from '#lib/vodb-model.ts';
	import ActiveFilters from './ActiveFilters.svelte';
	import { DIFFICULTY_STEPS, YEAR_STEPS } from './range-steps.ts';
	import RangeMenu from './RangeMenu.svelte';

	/**
	 * The filter form. It is a plain GET form: submitting it IS the navigation, so every filter lands
	 * in the URL and the page works without JavaScript; with it, every filter acts when it is changed.
	 * Field names are the URL parameter names, `PARAM` of `#lib/search-params.ts`.
	 *
	 * The page's filters are only the defaults of the fields. That is what they start from, and what a
	 * reset puts them back to: after a new search, so that they say what the address says, but not when
	 * the scripts load, which would take away what the reader has filled in before.
	 */
	let {
		asked,
		filters,
		facets,
		total
	}: {
		/** What was typed, and the filters set by hand. */
		asked: ProblemFilters;
		/** What the fields show: those, and the filters that the words were read as. */
		filters: ProblemFilters;
		facets: Facets;
		/** How many problems it finds as it stands. */
		total: number | null;
	} = $props();

	const listOf = (all: Choice[]): Choices => ({ all, headings: new Map() });
	const competitions = $derived(competitionChoices(facets.competitions));
	const topics = $derived(topicChoices(facets.topics));
	const answers = $derived(
		listOf(facets.answerTypes.map((kind) => ({ value: kind, title: answerKindName(kind) })))
	);
	const languages = $derived(
		listOf(
			facets.languages
				.map((language) => ({ value: language, title: languageName(language) }))
				.sort((a, b) => a.title.localeCompare(b.title))
		)
	);

	/** The search with other values for some of its filters. */
	const hrefWith = (changes: Partial<ProblemFilters>) => changedHref(filters, asked, changes);

	const active = $derived(activeFilterCount({ ...filters, q: undefined }));
	const change = $derived(topicSwitch(filters, asked));

	/** On a narrow screen the filters are folded away. */
	let isUnfolded = $state(false);
	let folding: HTMLInputElement;
	function fold() {
		isUnfolded = false;
		// the button that was pressed is folded away with them
		folding.focus();
	}

	/** The field somebody is typing into, until it is sent. */
	let unsent: EventTarget | null = null;
	const listens: Attachment<HTMLFormElement> = (form) => {
		const stops = [
			on(form, 'input', ({ target }) => (unsent = target)),
			on(form, 'submit', () => (unsent = null)),
			on(form, 'reset', () => (unsent = null)),
			on(form, 'change', ({ target }) => {
				const isField = target instanceof HTMLInputElement || target instanceof HTMLSelectElement;
				// the query waits for Enter or the button, and what has no name is no filter
				if (!isField || !target.name || target.name === PARAM.q) return;
				if (target.name === PARAM.topic) clearBelow(form, target.value);
				form.requestSubmit();
			})
		];
		return () => stops.forEach((stop) => stop());
	};

	/** Whoever goes from a topic to the one above it means the last of the two. */
	function clearBelow(form: HTMLFormElement, topic: string) {
		for (const box of form.querySelectorAll<HTMLInputElement>(`input[name="${PARAM.topic}"]`)) {
			if (box.value.startsWith(`${topic}/`)) box.checked = false;
		}
	}

	let form: HTMLFormElement;
	let shown: ProblemFilters | undefined;
	$effect(() => {
		// a new search; at first the fields are the reader's
		const isNew = shown !== undefined && shown !== filters;
		shown = filters;
		if (!isNew) return;
		const typing =
			unsent instanceof HTMLInputElement && unsent === document.activeElement ? unsent : null;
		const typed = typing?.value ?? '';
		form.reset();
		if (typing) {
			typing.value = typed;
			unsent = typing;
		}
	});
</script>

<!-- not validated by the browser: what cannot be a year is dropped by `parseSearch`. A search leaves
     the focus where it is, and the list that is open -->
<form
	bind:this={form}
	id={SEARCH_FORM}
	method="GET"
	action="/search"
	role="search"
	novalidate
	data-sveltekit-reset="false"
	class="grid gap-3"
	data-testid="filters"
	{@attach listens}
>
	<SearchField value={asked.q} />
	{#if !isSameSearch(asked, filters)}
		<input type="hidden" name={PARAM.before} value={serializeSearch({ filters: asked })} />
	{/if}
	{#if filters.everyTopic}<input type="hidden" name={PARAM.everyTopic} value={EVERY_TOPIC} />{/if}

	<!-- A checkbox folds the filters, without script. `form=""`: it is a field of no form, so nothing of
	     it is in the address, and a new search does not fold them again. -->
	<div class="group/filters">
		<input
			bind:this={folding}
			id="show-filters"
			type="checkbox"
			form=""
			bind:checked={isUnfolded}
			class="peer sr-only lg:hidden"
		/>
		<label
			for="show-filters"
			class="flex h-9 w-fit cursor-pointer items-center gap-2 border border-input px-3 text-sm transition-colors select-none peer-checked:border-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring hover:border-foreground lg:hidden"
		>
			<SlidersIcon class="size-4" />
			Filters{active > 0 ? ` (${active})` : ''}
		</label>
		<div
			class="relative grid grid-cols-2 gap-2 max-lg:mt-2 not-group-has-[#show-filters:checked]/filters:max-lg:hidden sm:max-lg:grid-cols-4 lg:grid-cols-6"
			data-testid="filter-fields"
		>
			<Picker
				name={PARAM.topic}
				label="Topic"
				isWide
				choices={topics}
				chosen={filters.topics ?? []}
				clearHref={hrefWith({ topics: undefined, everyTopic: undefined })}
			/>
			<Picker
				name={PARAM.competition}
				label="Contest"
				isWide
				choices={competitions}
				chosen={filters.competitions ?? []}
				clearHref={hrefWith({ competitions: undefined })}
			/>
			<RangeMenu
				label="Difficulty"
				unit="Difficulty "
				from={{
					name: PARAM.difficultyMin,
					value: filters.difficultyMin,
					placeholder: String(DIFFICULTY_MIN)
				}}
				to={{
					name: PARAM.difficultyMax,
					value: filters.difficultyMax,
					placeholder: String(DIFFICULTY_MAX)
				}}
				bounds={{ min: DIFFICULTY_MIN, max: DIFFICULTY_MAX }}
				step={0.1}
				steps={DIFFICULTY_STEPS}
				hrefOf={({ from, to }) => hrefWith({ difficultyMin: from, difficultyMax: to })}
			/>
			<RangeMenu
				label="Years"
				from={{
					name: PARAM.yearFrom,
					value: filters.yearFrom,
					placeholder: String(facets.years?.min ?? '')
				}}
				to={{
					name: PARAM.yearTo,
					value: filters.yearTo,
					placeholder: String(facets.years?.max ?? '')
				}}
				bounds={facets.years}
				steps={YEAR_STEPS}
				hrefOf={({ from, to }) => hrefWith({ yearFrom: from, yearTo: to })}
			/>
			<Picker
				name={PARAM.answer}
				label="Answer"
				choices={answers}
				chosen={filters.answerTypes ?? []}
				clearHref={hrefWith({ answerTypes: undefined })}
			/>
			<Picker
				name={PARAM.language}
				label="Language"
				opens="left"
				isSingle
				choices={languages}
				chosen={filters.language ? [filters.language] : []}
				clearHref={hrefWith({ language: undefined })}
			/>
			<!-- everything has acted already, but for a reader without script -->
			<Button id="show-problems" type="submit" variant="outline" class="lg:hidden" onclick={fold}>
				Show {total === null ? 'problems' : plural(total, 'problem')}
			</Button>
		</div>
		{#if active > 0}
			<!-- what is in effect while the filters are folded away -->
			<div class="mt-3 group-has-[#show-filters:checked]/filters:hidden lg:hidden">
				<ActiveFilters {asked} {filters} {facets} />
			</div>
		{/if}
	</div>
	{#if active > 1 || change}
		<!-- on a narrow screen these are with the filters in effect -->
		<ul class="flex gap-4 text-sm max-lg:hidden">
			{#if change}<li><a href={change.href} class="text-link">{change.label}</a></li>{/if}
			<li><a href="/search" class="text-link">Clear all</a></li>
		</ul>
	{/if}
</form>
