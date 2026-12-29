<script lang="ts">
	import type { Snippet } from 'svelte';
	import InfoPopover from './InfoPopover.svelte';

	/** What stands before the difficulty of a problem on its own page, and what the number means. Judge copies this file. */
	let {
		href,
		class: className,
		children
	}: {
		/** The section "Difficulty" of the Database's page About. */
		href: string;
		class?: string;
		/** The label: "Estimated difficulty 6.3". */
		children: Snippet;
	} = $props();
</script>

<InfoPopover name="About the estimate" label={children} class={className}>
	<p>
		From 1 (first contests) to 10 (hardest IMO problems). Estimated from the contest and the problem
		number.
	</p>
	<a {href} class="w-fit text-link">How it’s estimated</a>
</InfoPopover>
