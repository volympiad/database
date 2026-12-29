<script lang="ts">
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import SubjectMark from '#lib/components/SubjectMark.svelte';
	import type { MeaningLink, OfferLink } from './offer-links.ts';

	/**
	 * The way to what the search is near to: a whole paper, a contest, a topic. Below it what else
	 * the query may have meant.
	 */
	let { near, others }: { near: OfferLink[]; others: MeaningLink[] } = $props();
</script>

{#if near.length > 0 || others.length > 0}
	<div class="mb-5 grid gap-1.5 print:hidden">
		{#if near.length > 0}
			<ul class="grid gap-1.5" aria-label="You may be looking for" data-testid="offers">
				{#each near as { href, name, what, topic } (href)}
					<li>
						<a {href} class="group inline-flex items-baseline gap-1.5">
							{#if topic}<SubjectMark {topic} />{/if}
							<span>
								<span class="font-medium underline-offset-4 group-hover:underline">
									{name}
								</span><span class="text-muted-foreground">
									: {what}
								</span>
							</span>
							<ArrowRightIcon class="size-3.5 shrink-0 self-center" aria-hidden />
						</a>
					</li>
				{/each}
			</ul>
		{/if}
		{#if others.length > 0}
			<p class="text-sm" data-testid="other-meanings">
				<span class="text-muted-foreground">Also:</span>
				{#each others as { href, name }, index (href)}
					{index > 0 ? ', ' : ''}<a {href} class="text-link">{name}</a>
				{/each}
			</p>
		{/if}
	</div>
{/if}
