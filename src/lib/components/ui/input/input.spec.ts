import { render } from 'svelte/server';
import type { ComponentProps } from 'svelte';
import { expect, it } from 'vitest';
import { Input } from './index.js';

// was: a search without script lost its words with the first filter that was set
it('has its default in the HTML of the server, for a form that is sent without script', () => {
	const html = (props: ComponentProps<typeof Input>) => render(Input, { props }).body;
	expect(html({ defaultValue: 'windmill' })).toContain('value="windmill"');
	expect(html({ defaultValue: 2000 })).toContain('value="2000"');
	expect(html({ value: 'typed', defaultValue: 'windmill' })).toContain('value="typed"');
	expect(html({})).not.toContain('value=');
});
