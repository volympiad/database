<script lang="ts">
	import PrinterIcon from '@lucide/svelte/icons/printer';
	import ScriptButton from '#lib/components/ScriptButton.svelte';

	/** Prints the page, see `print.css`. */
	async function print() {
		// a figure further down is not fetched until the reader comes near it, and would leave a gap
		const figures = document.querySelectorAll<HTMLImageElement>('img[loading="lazy"]');
		await Promise.all(
			Array.from(figures, async (figure) => {
				figure.loading = 'eager';
				// one that cannot be loaded prints as its description, and holds up nothing
				await figure.decode().catch(() => undefined);
			})
		);
		window.print();
	}
</script>

<ScriptButton onclick={print} variant="outline"><PrinterIcon />Print</ScriptButton>
