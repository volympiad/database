<script lang="ts">
	import Mark from './Mark.svelte';

	/** The link home: mark and name. A phone shows the short form; the full name is always read out. */
	let { of, onclick }: { of: 'home' | 'database' | 'judge' | 'arena'; onclick?: () => void } =
		$props();

	const PRODUCT = { home: '', database: 'Database', judge: 'Judge', arena: 'Arena' };
	const product = $derived(PRODUCT[of]);
</script>

<a
	href="/"
	aria-label="Virtual Olympiad {product}"
	{onclick}
	class="flex shrink-0 items-center gap-2.5 font-title text-[1.0625rem] leading-none"
>
	<Mark {of} class="size-8" />
	<span class="whitespace-nowrap select-none">
		{#if product}
			<b><span class="sm:hidden">VO</span><span class="max-sm:hidden">Virtual Olympiad</span></b>
			<i>{product}</i>
		{:else}
			<b>Virtual Olympiad</b>
		{/if}
	</span>
</a>
