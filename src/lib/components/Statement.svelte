<script lang="ts">
	import { directionOf } from '#lib/labels.ts';
	import { cn } from '#lib/utils.js';
	import type { LanguageCode } from '#lib/vodb-model.ts';

	/**
	 * Typographic wrapper for a pre-rendered statement. `html` comes from the database, where
	 * the ingest pipeline has already reduced it to an allowlist of tags and KaTeX markup.
	 */
	let {
		html,
		language,
		class: className
	}: {
		html: string;
		/** Decides hyphenation, the voice of a screen reader, and which way the text runs. */
		language: LanguageCode | null;
		class?: string;
	} = $props();
</script>

<div
	class={cn('vo-statement', className)}
	lang={language ?? undefined}
	dir={language ? directionOf(language) : undefined}
>
	{@html html}
</div>
