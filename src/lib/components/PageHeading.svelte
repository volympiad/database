<script lang="ts">
	/** The title of a page, and below it one line of facts: "25 problems · 75 min". */
	let {
		title,
		fullName,
		facts = []
	}: {
		title: string;
		/** The whole name, where the title is short for it. */
		fullName?: string;
		facts?: (string | null | undefined)[];
	} = $props();

	/** Names of contests run to a hundred letters, which at full size fill a phone's screen. */
	const LONG = 60;
	const line = $derived(facts.filter(Boolean).join(' · '));
</script>

<h1 class={title.length > LONG ? 'font-title text-2xl leading-snug text-balance' : 'title-page'}>
	{title}
</h1>
{#if fullName}<p class="mt-1.5 text-lg text-pretty">{fullName}</p>{/if}
{#if line}<p class="mt-1.5 text-muted-foreground" data-testid="facts">{line}</p>{/if}
