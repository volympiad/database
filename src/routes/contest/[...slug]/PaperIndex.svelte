<script lang="ts">
	import EstimatedDifficulty from '#lib/components/EstimatedDifficulty.svelte';
	import SubjectLegend from '#lib/components/SubjectLegend.svelte';
	import SubjectMark, { subjectColor } from '#lib/components/SubjectMark.svelte';
	import { formatDifficulty } from '#lib/labels.ts';
	import { DIFFICULTY_MAX, type ContestEntry } from '#lib/vodb-model.ts';

	/**
	 * How hard each problem of a paper is, with a bar as long, and the subjects for whoever asks. It stays beside
	 * the paper, in a box as high as the window, and marks the problem being read.
	 */
	let { entries }: { entries: ContestEntry[] } = $props();

	const rows = $derived(
		entries.map(({ label, problem }) => ({
			label,
			slug: problem.appearance.slug,
			subject: problem.subjects.at(0),
			difficulty: problem.difficulty
		}))
	);

	/** Below the header of the page, in pixels: where a link of this index puts the problem it leads to. */
	const TOP = 64;
	let box: HTMLElement;
	let read = $state<string>();

	/**
	 * The problem being read is the last to begin above a line across the window, right below the header.
	 * On the last screen the line goes down to the bottom, so that the last problems have their turn as
	 * well, which no scrolling brings to the top.
	 */
	function follow() {
		const way = document.documentElement.scrollHeight - innerHeight;
		const last = Math.min(way, innerHeight);
		const onLast = last > 0 ? Math.max(0, 1 - (way - scrollY) / last) : 0;
		const line = TOP + onLast * (innerHeight - TOP);
		read = rows.findLast(({ slug }) => {
			const problem = document.getElementById(slug);
			return problem !== null && problem.getBoundingClientRect().top <= line;
		})?.slug;
	}
	$effect(follow);

	// keeps the marked row of a long paper in sight, without moving the page
	$effect(() => {
		const row = box.querySelector<HTMLElement>(`a[href="#${read}"]`);
		// at the beginning of the paper one sees what these numbers are
		if (!row || read === rows[0].slug) {
			box.scrollTop = 0;
			return;
		}
		const isInSight =
			row.offsetTop >= box.scrollTop &&
			row.offsetTop + row.offsetHeight <= box.scrollTop + box.clientHeight;
		if (!isInSight) box.scrollTop = row.offsetTop - box.clientHeight / 2;
	});
</script>

<svelte:window onscroll={follow} onresize={follow} />

<div
	bind:this={box}
	class="sticky top-[calc(var(--header-height)+1.5rem)] max-h-[calc(100dvh-var(--header-height)-3rem)] overflow-y-auto border-t border-foreground pt-3 pr-4"
>
	<div class="group/index">
		<EstimatedDifficulty href="/about#difficulty">
			<h2 class="title-section">Estimated difficulty</h2>
		</EstimatedDifficulty>
		{#if rows.some(({ subject }) => subject)}
			<!-- open, it lets the marks of the rows be seen: without script as well -->
			<details class="group mt-2 text-sm">
				<summary class="disclosure">
					<span class="group-open:hidden">Show topics</span>
					<span class="hidden group-open:inline">Hide topics</span>
				</summary>
				<div class="mt-2"><SubjectLegend topics={rows.map(({ subject }) => subject?.slug)} /></div>
			</details>
		{/if}
		<ol class="mt-3 text-sm">
			{#each rows as { label, slug, subject, difficulty } (slug)}
				<li>
					<a
						href="#{slug}"
						aria-current={slug === read ? 'location' : undefined}
						class="group grid grid-cols-[1.75rem_1rem_1fr_1.75rem] items-center gap-x-2 py-0.5 tabular-nums aria-[current]:bg-muted aria-[current]:font-medium"
					>
						<span class="text-right group-hover:underline">
							<span class="sr-only">Problem</span>
							{label}
						</span>
						<span class="invisible group-has-open/index:visible">
							{#if subject}<SubjectMark topic={subject.slug} label={subject.name} />{/if}
						</span>
						{#if difficulty}
							<span
								class={[
									'block h-1.5 bg-muted-foreground group-has-open/index:bg-current',
									subjectColor(subject?.slug)
								]}
								style:width="{(difficulty / DIFFICULTY_MAX) * 100}%"
							></span>
							<span class="text-right text-muted-foreground">
								<span class="sr-only">difficulty</span>
								{formatDifficulty(difficulty)}
							</span>
						{/if}
					</a>
				</li>
			{/each}
		</ol>
	</div>
</div>
