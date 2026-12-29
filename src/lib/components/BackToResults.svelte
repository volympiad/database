<script lang="ts">
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { beforeNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { carryOn, wayBackFrom, type WayBack } from '#lib/way-back.ts';

	/** The way back to the search this page was opened from, if it was, and on to the next it found. */
	let { class: className }: { class?: string } = $props();

	let way = $state<WayBack | null>(null);
	$effect(() => {
		way = wayBackFrom(page.url);
	});
	beforeNavigate(({ from, to }) => {
		if (from && to) carryOn(from.url, to.url);
	});

	function onclick(event: MouseEvent) {
		const isPlain = event.button === 0 && !(event.metaKey || event.ctrlKey || event.shiftKey);
		if (!way?.isDirect || !isPlain) return;
		// to the place in the list the reader left, and not to its top
		event.preventDefault();
		history.back();
	}
</script>

{#if way}
	<p class={['flex flex-wrap justify-between gap-x-6 gap-y-1 text-sm', className]}>
		<a href={way.href} {onclick} class="inline-flex items-center gap-1.5 text-link">
			<ArrowLeftIcon class="size-4" /> Back to results
		</a>
		{#if way.next}
			<a href={way.next} class="inline-flex items-center gap-1.5 text-link">
				Next result <ArrowRightIcon class="size-4" />
			</a>
		{/if}
	</p>
{/if}
