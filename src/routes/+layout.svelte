<script lang="ts">
	import 'katex/dist/katex.min.css';
	import './layout.css';
	import SearchIcon from '@lucide/svelte/icons/search';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import MobileMenu from '#lib/components/MobileMenu.svelte';
	import SearchField from '#lib/components/SearchField.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import Wordmark from '#lib/components/Wordmark.svelte';
	import { goToSearchField, isForPage } from '#lib/keys.ts';
	import { drawScrollbars } from '#lib/scrollbar/scrollbars.ts';
	import { currentOf, nav, site } from '#lib/site.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	onMount(drawScrollbars);

	// Page scripts load after the page is shown, and a click on a control that only script can work
	// would be lost until then. Such controls are disabled until this turns true: an effect of the
	// root layout runs last, when every component of the page is listening.
	let interactive = $state(false);
	$effect(() => {
		interactive = true;
	});

	const preview = $derived(page.data.preview);

	/** The large search field of these pages is all they need. */
	const hasOwnField = $derived(['/', '/search'].includes(page.url.pathname));

	function onkeydown(event: KeyboardEvent) {
		if (event.key !== '/' || !isForPage(event)) return;
		event.preventDefault();
		if (!goToSearchField()) void goto('/search');
	}
</script>

<svelte:window {onkeydown} />

<svelte:head>
	<meta name="author" content="Charles Ran" />
	<meta property="og:site_name" content={site.name} />
	<meta property="og:type" content="website" />
	{#if preview}
		<meta property="og:title" content={preview.title} />
		<meta property="og:description" content={preview.description} />
		<meta name="description" content={preview.description} />
	{/if}
	{#if page.url.pathname === '/'}
		<meta property="og:image" content="{site.url}/link-preview.png" />
		<meta property="og:image:width" content="1200" />
		<meta property="og:image:height" content="630" />
		<meta
			property="og:image:alt"
			content="The logo, a V and an O that overlap, and the words: {site.name}. Search and read math contest problems."
		/>
		<meta name="twitter:card" content="summary_large_image" />
	{:else}
		<!-- small, so that the words are what one reads -->
		<meta property="og:image" content="{site.url}/apple-touch-icon.png" />
		<meta property="og:image:width" content="180" />
		<meta property="og:image:height" content="180" />
		<meta property="og:image:alt" content="The logo, a V and an O that overlap" />
		<meta name="twitter:card" content="summary" />
	{/if}
</svelte:head>

<a
	href="#main"
	class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium"
>
	Skip to content
</a>

<header class="sticky top-0 z-50 w-full border-b bg-background site-band">
	<div class="container flex h-14 items-center gap-2 md:gap-6 lg:gap-10">
		<div class="vo-needs-script contents"><MobileMenu disabled={!interactive} /></div>
		<Wordmark of="database" />
		<nav class="hidden h-full gap-5 text-sm md:flex lg:gap-7" aria-label="Main">
			{#each nav as item (item.href)}
				<a href={item.href} aria-current={currentOf(item, page.url.pathname)} class="nav-link">
					{item.title}
				</a>
			{/each}
		</nav>
		<div class="-mr-2.5 ml-auto flex min-w-0 flex-1 items-center justify-end">
			{#if !hasOwnField}
				<form action="/search" role="search" class="mr-1 w-full max-w-72 max-lg:hidden">
					<SearchField place="header" />
				</form>
				<!-- a narrow header has no room for a field -->
				<Button href="/search" variant="ghost" size="icon" class="lg:hidden">
					<SearchIcon class="size-4" />
					<span class="sr-only">Search</span>
				</Button>
			{/if}
			<div class="vo-needs-script contents"><ThemeToggle disabled={!interactive} /></div>
		</div>
	</div>
	<noscript>
		<!-- The menu button and the theme switch work with JavaScript only. Without it they are
		     taken away, and on a narrow screen the links of the menu are set out under the bar. -->
		<style>
			.vo-needs-script {
				display: none;
			}
		</style>
		<nav
			class="flex items-center justify-around border-t px-2 py-2 text-sm md:hidden"
			aria-label="Main (no script)"
		>
			{#each nav as item (item.href)}
				<a href={item.href} class="text-muted-foreground">{item.title}</a>
			{/each}
		</nav>
	</noscript>
</header>

<!-- a page that is slow to come: the old one fades, since the browser itself shows nothing -->
<main
	id="main"
	tabindex="-1"
	class="scroll-mt-(--header-height) outline-none aria-busy:opacity-50 aria-busy:transition-opacity aria-busy:delay-300"
	aria-busy={navigating.to !== null}
>
	{@render children()}
</main>

<SiteFooter />
