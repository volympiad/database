<script lang="ts">
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import Statement from '#lib/components/Statement.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { languageName } from '#lib/labels.ts';
	import type { LanguageCode, ProblemDetail } from '#lib/vodb-model.ts';

	/** The text of a problem and the languages it can be read in, or the way to it where it may not be shown. */
	let {
		problem,
		languageHref,
		class: className
	}: {
		problem: ProblemDetail;
		/** The address of the same view in another language. */
		languageHref: (language: LanguageCode) => string;
		class?: string;
	} = $props();

	const otherLanguages = $derived(
		problem.languages.filter((language) => language !== problem.statementLanguage)
	);
</script>

{#if problem.statementHtml}
	<Statement html={problem.statementHtml} language={problem.statementLanguage} class={className} />
	{#if problem.statementLanguage && otherLanguages.length > 0}
		<p class="mt-4 text-sm text-muted-foreground print:hidden" data-testid="languages">
			Read in
			{#each otherLanguages as language, index (language)}
				{index > 0 ? ', ' : ''}<a
					href={languageHref(language)}
					hreflang={language}
					data-sveltekit-reset="false"
					class="text-link"
				>
					{languageName(language)}
				</a>{language === problem.originalLanguage ? ' (the original)' : ''}{/each}
		</p>
	{/if}
{:else}
	<div data-testid="link-only">
		<p>Text not available here</p>
		{#if problem.provenance.sourceUrl}
			<Button
				href={problem.provenance.sourceUrl}
				target="_blank"
				rel="noreferrer"
				variant="outline"
				class="mt-4"
			>
				Read it at {problem.provenance.sourceName}
				<ExternalLinkIcon class="size-4" />
			</Button>
		{/if}
	</div>
{/if}
