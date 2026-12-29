import { expect, it } from 'vitest';
import { hoverBackgrounds, hoverBackgroundsIn } from '../../tests/hover-backgrounds.ts';

it('every way to write a background under the pointer is found', () => {
	for (const source of [
		'class="p-1 hover:bg-muted"',
		'class="group-hover/row:bg-accent"',
		'class="hover:before:bg-muted"',
		'a:hover { background: var(--muted); }',
		'a { &:hover { color: red; background-color: #eee; } }'
	]) {
		expect(hoverBackgrounds(source), source).toHaveLength(1);
	}
	expect(hoverBackgrounds('class="bg-muted hover:underline"')).toEqual([]);
	expect(hoverBackgrounds('a:hover { color: red; } p { background: white; }')).toEqual([]);
});

// was: gray rows in lists, menus and the index of a paper. The source is searched, so a new page is held to it too.
it('nothing but a solid button gets another background under the pointer', () => {
	expect(hoverBackgroundsIn(new URL('../', import.meta.url))).toEqual([
		'lib/components/ui/button/button.svelte: hover:bg-primary/85',
		'lib/components/ui/button/button.svelte: hover:bg-border'
	]);
});
