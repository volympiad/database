<script lang="ts">
	import Prose from '#lib/components/Prose.svelte';
	import { formatCount, licenceName } from '#lib/labels.ts';
	import type { SourceSummary } from '#lib/vodb-model.ts';
	import { links, pageTitle, site } from '#lib/site.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** Most problems are from these; the rest is there for the asking. */
	const SHOWN = 20;
</script>

{#snippet rows(sources: SourceSummary[])}
	<ul class="divide-y border-b">
		{#each sources as { name, url, licences, problems } (name)}
			<li
				class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 py-2 sm:grid-cols-[minmax(0,1fr)_11rem_5rem]"
			>
				<span class="font-medium">
					{#if url}<a href={url} target="_blank" rel="noreferrer" class="text-link">
							{name}
						</a>{:else}{name}{/if}
				</span>
				<!-- on a phone below the name -->
				<span class="text-muted-foreground max-sm:order-last max-sm:col-span-2">
					{#each licences as licence, index (licence.name)}
						{index > 0 ? ', ' : ''}{#if licence.url}<a
								href={licence.url}
								target="_blank"
								rel="noreferrer"
								class="text-link"
							>
								{licenceName(licence.name)}
							</a>{:else}{licenceName(licence.name)}{/if}
					{/each}
				</span>
				<span class="text-right tabular-nums">
					{formatCount(problems)} <span class="sr-only">problems</span>
				</span>
			</li>
		{/each}
	</ul>
{/snippet}

<svelte:head>
	<title>{pageTitle('Rights and corrections')}</title>
	<meta
		name="description"
		content="Who owns the problems in the {site.name}, how they are credited, and how to ask for a correction or removal."
	/>
</svelte:head>

<Prose title="Rights and corrections">
	<p>
		The problems belong to the people and organizations who wrote them. This site is free and
		non-commercial.
	</p>

	<h2 id="removal">Correction or removal</h2>
	<p>
		If you hold the rights to a problem and want it credited differently or taken down, send us the
		links to its pages and tell us what to change.
	</p>
	<p data-testid="takedown-contact">
		<a href={links.issues}>Open an issue on GitHub</a>
	</p>

	<h2>Credit</h2>
	<p>
		Every problem ends with its credit. It names the rights holder where we know it, usually the
		organizer of the contest, then the source of the text, and the license if there is one.
	</p>

	<h2>Reuse</h2>
	<p>
		To publish or reuse a problem, follow the terms of its rights holder. We can’t give you
		permission. A problem without a license isn’t free to reuse, and the license of a transcription
		or data set covers that work, not the problem.
	</p>

	<!--
		This section is generated from the database on purpose: the page must not claim more about
		our sources than the data supports. Any sentence of policy added here ("we only import
		from...") has to hold for every row of the list, and needs the owner's wording.
	-->
	<h2>Sources and licenses</h2>
	{#if data.sources === null}
		<p data-testid="sources-unavailable">The list of sources didn’t load. Try again in a minute.</p>
	{:else}
		<div class="not-prose text-sm" data-testid="sources">
			<p
				class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 border-b border-foreground pb-1.5 text-muted-foreground sm:grid-cols-[minmax(0,1fr)_11rem_5rem]"
				aria-hidden="true"
			>
				<span>{formatCount(data.sources.length)} sources</span>
				<span class="max-sm:hidden">License</span>
				<span class="text-right">Problems</span>
			</p>
			{@render rows(data.sources.slice(0, SHOWN))}
			{#if data.sources.length > SHOWN}
				<details class="group">
					<summary class="disclosure py-2.5 group-open:hidden">
						Show all {formatCount(data.sources.length)}
					</summary>
					{@render rows(data.sources.slice(SHOWN))}
				</details>
			{/if}
		</div>
	{/if}
</Prose>
