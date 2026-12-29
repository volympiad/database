<script lang="ts">
	import { links } from '#lib/site.ts';

	const sites = [
		{ title: 'Virtual Olympiad', href: links.home },
		{ title: 'Database', href: null },
		{ title: 'Judge', href: links.judge },
		{ title: 'Arena', href: links.arena },
		{ title: 'Rights', href: '/rights' }
	];
	const linkClass = 'underline-offset-4 hover:text-foreground hover:underline';
</script>

<footer class="mt-20 border-t text-sm text-muted-foreground">
	<div
		class="container flex flex-col gap-x-8 gap-y-4 py-8 sm:flex-row sm:flex-wrap sm:justify-between"
	>
		<p>
			Built by
			<a href={links.author} class="font-medium text-foreground underline-offset-4 hover:underline">
				Charles Ran
			</a>
			<span aria-hidden="true" class="mx-1.5">·</span>
			<a href={links.github} class={linkClass}>Source code</a>
		</p>
		<nav aria-label="Virtual Olympiad">
			<ul class="flex flex-wrap gap-x-5 gap-y-2">
				{#each sites as { title, href } (title)}
					<li>
						{#if href}
							<a {href} class={linkClass}>{title}</a>
						{:else}
							<span aria-current="true" class="font-medium text-foreground">{title}</span>
						{/if}
					</li>
				{/each}
			</ul>
		</nav>
	</div>
</footer>
