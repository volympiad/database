<script lang="ts">
	import MenuIcon from '@lucide/svelte/icons/menu';
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Sheet from '#lib/components/ui/sheet/index.js';
	import Wordmark from './Wordmark.svelte';
	import { currentOf, nav } from '#lib/site.ts';

	let { disabled }: { disabled: boolean } = $props();

	let open = $state(false);
</script>

<Sheet.Root bind:open>
	<Sheet.Trigger {disabled}>
		{#snippet child({ props })}
			<Button {...props} variant="ghost" size="icon" class="-ml-2 text-base md:hidden">
				<MenuIcon class="size-5" />
				<span class="sr-only">Toggle menu</span>
			</Button>
		{/snippet}
	</Sheet.Trigger>
	<Sheet.Content side="left" class="pr-0">
		<Sheet.Header class="px-6 pt-4 pb-0">
			<Sheet.Title>
				<Wordmark of="database" onclick={() => (open = false)} />
			</Sheet.Title>
			<Sheet.Description class="sr-only">Site navigation</Sheet.Description>
		</Sheet.Header>
		<nav class="flex flex-col px-6 pb-10 text-base" aria-label="Mobile">
			{#each nav as item (item.href)}
				<a
					href={item.href}
					onclick={() => (open = false)}
					aria-current={currentOf(item, page.url.pathname)}
					class="border-b py-3 text-muted-foreground hover:text-foreground aria-[current]:font-medium aria-[current]:text-foreground"
				>
					{item.title}
				</a>
			{/each}
		</nav>
	</Sheet.Content>
</Sheet.Root>
