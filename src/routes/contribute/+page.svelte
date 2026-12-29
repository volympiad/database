<script lang="ts">
	import Prose from '#lib/components/Prose.svelte';
	import { links, pageTitle, site } from '#lib/site.ts';
</script>

<svelte:head>
	<title>{pageTitle('Contribute')}</title>
	<meta
		name="description"
		content="Report a mistake in the {site.name}, suggest a contest, or help with the code."
	/>
</svelte:head>

<Prose title="Contribute">
	<h2>Report a mistake</h2>
	<p>
		Press “Report a mistake” below the problem. It opens a form on GitHub, where you need an
		account.
	</p>

	<h2>Suggest a contest</h2>
	<p>
		<a href={links.issues}>Open an issue on GitHub</a> with a link to the organizer’s past problems, and
		to their terms of use if there are any. We don’t copy from sites that forbid it.
	</p>

	<h2>Code</h2>
	<p>
		The <a href={links.github}>source code</a> is open, without the problems. Bugs and ideas are welcome
		as issues too.
	</p>
</Prose>
