import { expect, it } from 'vitest';
import { otherNames } from './names.ts';

it('gives the names that say more than the known ones, each once', () => {
	const known = ['Tournament of Towns', 'Towns', 'tot'];
	expect(
		otherNames(['Towns Tournament', 'ToT', 'Турнир городов', 'турнир  городов', 'a/b'], known)
	).toHaveLength(1);
});
