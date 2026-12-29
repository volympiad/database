<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import ScriptButton from '#lib/components/ScriptButton.svelte';

	/** Copies the LaTeX at an address of `/latex`. Give every address its own (`{#key address}`): it says what it has copied. */
	let { address }: { address: string } = $props();

	let outcome = $state<'copied' | 'failed' | null>(null);

	async function latex(): Promise<Blob> {
		const response = await fetch(address);
		if (!response.ok) throw new Error(`${address} answered ${response.status}`);
		return new Blob([await response.text()], { type: 'text/plain' });
	}

	async function copy() {
		try {
			// Safari takes nothing that comes after a wait, but it takes the promise of it
			await navigator.clipboard.write([new ClipboardItem({ 'text/plain': latex() })]);
			outcome = 'copied';
		} catch (cause) {
			console.warn('The LaTeX was not copied.', cause);
			outcome = 'failed';
		}
	}
</script>

<span class="vo-needs-script inline-flex flex-wrap items-center gap-y-1">
	<ScriptButton onclick={copy} variant="outline">
		{#if outcome === 'copied'}<CheckIcon />Copied{:else}<CopyIcon />Copy LaTeX{/if}
	</ScriptButton>
	<span role="status" class="text-sm text-muted-foreground">
		{#if outcome === 'copied'}
			<span class="sr-only">Copied</span>
		{:else if outcome === 'failed'}
			<span class="ml-3">
				Couldn’t copy.
				<a href={address} class="text-link" data-sveltekit-reload>Open as text</a>
			</span>
		{/if}
	</span>
</span>
