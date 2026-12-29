<script lang="ts">
	import Answer from '#lib/components/problem/Answer.svelte';
	import Appearances from '#lib/components/problem/Appearances.svelte';
	import Credit from '#lib/components/problem/Credit.svelte';
	import Facts from '#lib/components/problem/Facts.svelte';
	import Text from '#lib/components/problem/Text.svelte';
	import TextTools from '#lib/components/problem/TextTools.svelte';
	import Topics from '#lib/components/problem/Topics.svelte';
	import { unbroken } from '#lib/labels.ts';
	import { contestHref, languageToAsk, problemHref, type Choice } from '#lib/search-params.ts';
	import type { ProblemDetail } from '#lib/vodb-model.ts';

	/** A problem beside the list it was found in: to read, check and go on from. */
	let {
		problem,
		chooseHref
	}: {
		problem: ProblemDetail;
		chooseHref: (choice: Choice) => string;
	} = $props();

	const slug = $derived(problem.appearance.slug);
	const language = $derived(languageToAsk(problem));
	const pageHref = $derived(problemHref(slug, language));
	const contest = $derived(problem.appearance.contest);
</script>

<h2 class="font-title text-2xl leading-snug font-bold text-balance">
	<a href={pageHref} class="underline-offset-4 hover:underline">{unbroken(problem.title)}</a>
</h2>
<Facts {problem} class="mt-2" />

<div class="mt-6">
	<Text
		{problem}
		languageHref={(language) => chooseHref({ slug, language })}
		class="lg:text-[1.1875rem]"
	/>
</div>

<Answer {problem} level={3} class="mt-7" />

<div class="mt-7"><TextTools {problem} /></div>
<div class="mt-7 grid gap-6">
	<!-- the list may have found it under the name of another paper -->
	<Appearances {problem} id="also-in" level={3} />
	{#if contest}
		<p class="text-sm">
			<a href={contestHref(contest.slug, language)} class="text-link">All of {contest.name}</a>
		</p>
	{/if}
	<Topics {problem} />
</div>
<div class="mt-7 border-t pt-3"><Credit {problem} /></div>
