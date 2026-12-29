<script lang="ts" module>
	/** One step of the way down to a page. Without `href` it is the page the reader is on. */
	export interface Crumb {
		label: string;
		href?: string;
	}
</script>

<script lang="ts">
	/** The breadcrumb trail, from the top of the hierarchy down. */
	let { trail }: { trail: Crumb[] } = $props();
</script>

<!-- as high as the buttons to the neighbors, which some pages have beside it: so every title begins at one height -->
<nav aria-label="Breadcrumb" class="flex items-center text-sm text-muted-foreground md:min-h-8">
	<ol class="flex flex-wrap gap-x-2 gap-y-1">
		{#each trail as { label, href }, index (index)}
			<li class="flex gap-x-2 wrap-anywhere">
				{#if index > 0}<span aria-hidden="true">/</span>{/if}
				{#if href}
					<a {href} class="underline-offset-4 hover:text-foreground hover:underline">{label}</a>
				{:else}
					<span aria-current="page">{label}</span>
				{/if}
			</li>
		{/each}
	</ol>
</nav>
