<script lang="ts">
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import { cn, type WithElementRef } from '#lib/utils.js';
	import type { HTMLSelectAttributes } from 'svelte/elements';

	type Props = Omit<WithElementRef<HTMLSelectAttributes, HTMLSelectElement>, 'size'> & {
		size?: 'sm' | 'default' | 'lg';
	};

	let {
		ref = $bindable(null),
		value = $bindable(),
		class: className,
		size = 'default',
		children,
		...restProps
	}: Props = $props();

	const HEIGHT = { sm: 'h-8', default: 'h-9', lg: 'h-11' };
</script>

<div
	class={cn('relative w-fit has-[select:disabled]:opacity-50', className)}
	data-slot="native-select-wrapper"
>
	<select
		bind:value
		bind:this={ref}
		data-slot="native-select"
		class={[
			'w-full min-w-0 appearance-none border border-input bg-background py-1 pr-8 pl-2.5 text-sm transition-colors select-none hover:border-foreground disabled:pointer-events-none aria-invalid:border-destructive',
			HEIGHT[size]
		]}
		{...restProps}
	>
		{@render children?.()}
	</select>
	<ChevronDownIcon
		class="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
		aria-hidden
	/>
</div>
