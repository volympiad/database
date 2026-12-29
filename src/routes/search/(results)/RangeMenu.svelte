<script lang="ts">
	import { rangeLabel } from '#lib/active-filters.ts';
	import Menu from '#lib/components/Menu.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import type { RangeStep } from './range-steps.ts';

	interface End {
		/** Of the field, which is its id as well. */
		name: string;
		value: number | undefined;
		/** Shown while it is empty: where the range ends anyway. */
		placeholder: string;
	}

	/** A range to filter by: typed as two numbers, or one of a few that are ready. */
	let {
		label,
		unit = '',
		from,
		to,
		bounds,
		step = 1,
		steps,
		hrefOf
	}: {
		label: string;
		/** Before the numbers where they do not say what they are of. */
		unit?: string;
		from: End;
		to: End;
		bounds: { min: number; max: number } | null;
		step?: number;
		steps: readonly RangeStep[];
		/** The search with another range. */
		hrefOf: (range: Pick<RangeStep, 'from' | 'to'>) => string;
	} = $props();

	const chosen = $derived.by(() => {
		if (from.value === undefined && to.value === undefined) return null;
		const text = unit + rangeLabel(from.value, to.value);
		return text.charAt(0).toUpperCase() + text.slice(1);
	});
	/** Years say it in their names. */
	const hasNumbers = $derived(
		steps.every(({ from, to }) => from !== undefined && to !== undefined)
	);
</script>

{#snippet field({ name, value, placeholder }: End, word: 'from' | 'to')}
	<Input
		id={name}
		{name}
		type="number"
		inputmode={Number.isInteger(step) ? 'numeric' : 'decimal'}
		aria-label="{label} {word}"
		{placeholder}
		min={bounds?.min}
		max={bounds?.max}
		{step}
		defaultValue={value ?? ''}
		class="h-8 min-w-0 flex-1 [appearance:textfield] px-2 [&::-webkit-inner-spin-button]:appearance-none"
	/>
{/snippet}

<Menu {label} {chosen} clearHref={hrefOf({})}>
	<div class="flex items-center gap-1.5 border-b p-2">
		{@render field(from, 'from')}
		<span aria-hidden="true">–</span>
		{@render field(to, 'to')}
		<Button type="submit" variant="outline" size="sm">Show</Button>
	</div>
	<ul class="p-1">
		{#each steps as { label, from: least, to: most } (label)}
			<li>
				<a
					href={hrefOf({ from: least, to: most })}
					aria-current={least === from.value && most === to.value ? 'true' : undefined}
					data-sveltekit-reset="false"
					class="group/step flex justify-between gap-3 px-2 py-1 aria-current:font-medium"
				>
					<span class="underline-offset-4 group-hover/step:underline">{label}</span>
					{#if hasNumbers}
						<span class="text-muted-foreground tabular-nums">{rangeLabel(least, most)}</span>
					{/if}
				</a>
			</li>
		{/each}
	</ul>
</Menu>
