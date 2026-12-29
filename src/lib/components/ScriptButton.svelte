<script lang="ts">
	import { Button, type ButtonProps } from './ui/button/index.js';

	/** A button that only script can work: disabled until the page listens, and not there without script. */
	let { children, ...props }: ButtonProps = $props();

	let listens = $state(false);
	$effect(() => {
		listens = true;
	});
</script>

<span class="vo-needs-script contents">
	<Button disabled={!listens} {...props}>{@render children?.()}</Button>
</span>
