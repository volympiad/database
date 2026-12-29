<script lang="ts">
	import { cn, type WithElementRef } from '#lib/utils.js';
	import type { HTMLInputAttributes, HTMLInputTypeAttribute } from 'svelte/elements';

	type InputType = Exclude<HTMLInputTypeAttribute, 'file'>;

	type Props = WithElementRef<Omit<HTMLInputAttributes, 'type' | 'files'>> & { type?: InputType };

	// the binding starts with the default: while it is undefined, the server leaves the default out of the HTML
	let {
		ref = $bindable(null),
		defaultValue,
		value = $bindable(defaultValue),
		class: className,
		...restProps
	}: Props = $props();
</script>

<!-- the browser draws its button to clear a search field in blue -->
<input
	bind:this={ref}
	bind:value
	{defaultValue}
	data-slot="input"
	class={cn(
		'h-9 w-full min-w-0 border border-input bg-background px-2.5 py-1 text-base transition-colors placeholder:text-muted-foreground hover:border-foreground disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive md:text-sm [&::-webkit-search-cancel-button]:grayscale',
		className
	)}
	{...restProps}
/>
