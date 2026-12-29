<script lang="ts">
	import { editionName, languageName, yearId } from '#lib/labels.ts';
	import { contestHref } from '#lib/search-params.ts';
	import { withoutSeason } from '#lib/season.ts';
	import type { ContestDetail, ContestRef, LanguageCode } from '#lib/vodb-model.ts';
	import { otherLanguages } from './entries.ts';

	/** The papers nearest to this one that the buttons beside the title do not lead to, and its other languages. */
	let { contest, language }: { contest: ContestDetail; language: LanguageCode | undefined } =
		$props();

	/** More are a list of their own, which is on the page of the contest. */
	const MANY = 8;
	const languages = $derived(otherLanguages(contest.entries));
	const isBeside = (paper: ContestRef) =>
		[contest.previous?.slug, contest.next?.slug].includes(paper.slug);
	const sameYear = $derived(contest.sameYear.every(isBeside) ? [] : contest.sameYear);
	const years = $derived(
		[contest.yearBefore, contest.yearAfter].filter(
			(paper): paper is ContestRef => paper !== null && !isBeside(paper)
		)
	);
</script>

{#snippet links(papers: ContestRef[], nameOf: (paper: ContestRef) => string)}
	{#each papers as paper, index (paper.slug)}
		{index > 0 ? ', ' : ''}<a
			href={contestHref(paper.slug, language)}
			aria-label={paper.name}
			class="text-link"
		>
			{nameOf(paper)}
		</a>{/each}
{/snippet}

<ul
	class="mt-1.5 flex flex-wrap gap-x-5 gap-y-0.5 text-sm text-muted-foreground empty:hidden print:hidden"
	data-testid="other-papers"
>
	{#if sameYear.length > MANY}
		<li>
			<a href="/competition/{contest.competition.slug}#{yearId(contest.year)}" class="text-link">
				All of {editionName(contest)}
			</a>
		</li>
	{:else if sameYear.length > 0}
		<li>
			{editionName(contest)}:
			{@render links(sameYear, (paper) => withoutSeason(paper.paper) ?? paper.name)}
		</li>
	{/if}
	{#if years.length > 0}
		<li>Other years: {@render links(years, editionName)}</li>
	{/if}
	{#if languages.length > 0}
		<li>
			Read in
			{#each languages as other, index (other.language)}
				{index > 0 ? ', ' : ''}<a
					href={contestHref(contest.slug, other.ask)}
					hreflang={other.language}
					data-sveltekit-reset="false"
					class="text-link"
				>
					{languageName(other.language)}
				</a>{/each}
		</li>
	{/if}
</ul>
