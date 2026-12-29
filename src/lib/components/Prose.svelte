<script lang="ts">
	import type { Snippet } from 'svelte';
	import PageHeading from './PageHeading.svelte';

	/** Column for the text pages (about, contribute, rights). */
	let { title, children }: { title: string; children: Snippet } = $props();
</script>

<div class="container py-6 md:py-10">
	<article class="max-w-[46rem]">
		<PageHeading {title} />
		<div
			class="prose mt-6 max-w-none prose-neutral dark:prose-invert prose-headings:mt-9 prose-headings:mb-2 prose-headings:font-title prose-headings:text-[1.1875rem] prose-headings:font-bold prose-a:font-normal prose-a:decoration-foreground/40 prose-a:underline-offset-4 hover:prose-a:decoration-foreground"
		>
			{@render children()}
		</div>
	</article>
</div>
