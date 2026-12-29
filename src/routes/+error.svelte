<script lang="ts">
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/button/index.js';
	import { pageTitle } from '#lib/site.ts';

	/** What happened, and what to do, of an error that was described. */
	const [, happened, advice] = $derived(/^(.+?)\. (.+)$/.exec(page.error?.message ?? '') ?? []);
	/** A page that looks for something says itself what it has not found. */
	const title = $derived(
		page.status === 404
			? page.route.id === null
				? 'Page not found'
				: page.error?.message
			: (happened ?? 'Something went wrong')
	);
</script>

<svelte:head>
	<title>{pageTitle(title)}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="container py-16 md:py-24">
	<p class="text-muted-foreground tabular-nums">Error {page.status}</p>
	<h1 class="mt-2 title-page">{title}</h1>
	{#if page.status >= 500}
		<p class="mt-3 text-muted-foreground">{advice ?? 'Try again in a minute.'}</p>
	{/if}
	<div class="mt-8 flex flex-wrap gap-3">
		{#if page.status >= 500}
			<Button href={page.url.pathname + page.url.search} data-sveltekit-reload>Reload</Button>
		{:else}
			<Button href="/search">Search problems</Button>
			<Button variant="outline" href="/">Home</Button>
		{/if}
	</div>
</div>
