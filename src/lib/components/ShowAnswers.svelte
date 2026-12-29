<script lang="ts">
	import EyeIcon from '@lucide/svelte/icons/eye';
	import EyeOffIcon from '@lucide/svelte/icons/eye-off';
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/button/index.js';
	import { ANSWER_KEY } from './AnswerKey.svelte';

	/**
	 * Asks for the answers of the whole list, and takes them away again: a sheet is printed with them and without.
	 * Its page has the action `answers`, whose `key` goes to `AnswerKey`.
	 */
	let {
		isShown,
		address
	}: {
		isShown: boolean;
		/** Of the page, with the parameters it was asked for with: the action needs them again. */
		address: string;
	} = $props();

	const action = $derived.by(() => {
		const [path, search] = address.split('?');
		return `${path}?/answers${search ? `&${search}` : ''}`;
	});

	let isAsking = $state(false);
</script>

{#if isShown}
	<!-- the page as it was before the action -->
	<Button href={address} variant="outline" data-sveltekit-reset={false}>
		<EyeOffIcon />Hide answers
	</Button>
{:else}
	<form
		method="POST"
		{action}
		{@attach enhance(() => {
			isAsking = true;
			return async ({ update }) => {
				await update({ invalidateAll: false });
				isAsking = false;
				await tick();
				document.getElementById(ANSWER_KEY)?.focus();
			};
		})}
	>
		<Button type="submit" variant="outline" disabled={isAsking}><EyeIcon />Show answers</Button>
	</form>
{/if}
