<script lang="ts">
	import MoonIcon from '@lucide/svelte/icons/moon';
	import SunIcon from '@lucide/svelte/icons/sun';
	import { Button } from '#lib/components/ui/button/index.js';

	let { disabled }: { disabled: boolean } = $props();

	// The initial theme is applied by the inline script in app.html, before first paint.
	function toggle() {
		const root = document.documentElement;
		const dark = !root.classList.contains('dark');
		root.classList.toggle('dark', dark);
		root.style.colorScheme = dark ? 'dark' : 'light';
		try {
			localStorage.setItem('theme', dark ? 'dark' : 'light');
		} catch {
			// private mode: the choice lasts for this page only
		}
	}
</script>

<Button onclick={toggle} {disabled} variant="ghost" size="icon" class="relative">
	<SunIcon class="size-4 scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
	<MoonIcon class="absolute size-4 scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
	<span class="sr-only">Toggle theme</span>
</Button>
