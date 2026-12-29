<script lang="ts">
	import SubjectMark from '#lib/components/SubjectMark.svelte';
	import { formatCount } from '#lib/labels.ts';
	import { searchHref } from '#lib/search-params.ts';
	import type { Subject } from '#lib/subjects.ts';

	/** A subject with its largest topics, each a link to its problems. */
	let { subject }: { subject: Subject } = $props();

	const hrefOf = (slug: string) => searchHref({ filters: { topics: [slug] } });
</script>

<div class="border-t-2 border-foreground pt-4">
	<a href={hrefOf(subject.slug)} class="group flex items-center gap-2 sm:gap-3.5">
		<SubjectMark topic={subject.slug} class="size-6 sm:size-9" />
		<span>
			<span
				class="block font-title text-[1.0625rem] leading-tight group-hover:underline sm:text-[1.375rem]"
			>
				{subject.name}
			</span>
			<span class="text-sm text-muted-foreground tabular-nums">
				{formatCount(subject.problemCount)} problems
			</span>
		</span>
	</a>
	{#if subject.topics.length > 0}
		<!-- a phone has them in the filters -->
		<ul class="mt-3.5 space-y-1 text-sm max-sm:hidden">
			{#each subject.topics as { slug, name } (slug)}
				<li>
					<a
						href={hrefOf(slug)}
						class="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
					>
						{name}
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</div>
