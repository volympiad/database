/** The topic tree of the fixture and how a wiki category maps into it. */
import type { Topic } from '../../src/lib/vodb-model.ts';

export const TOPICS: Topic[] = [
	{ slug: 'algebra', name: 'Algebra', parent: null },
	{ slug: 'combinatorics', name: 'Combinatorics', parent: null },
	{ slug: 'geometry', name: 'Geometry', parent: null },
	{ slug: 'number-theory', name: 'Number Theory', parent: null },
	{ slug: 'combinatorics/logic', name: 'Logic', parent: 'combinatorics' },
	{ slug: 'combinatorics/probability', name: 'Probability', parent: 'combinatorics' },
	{ slug: 'geometry/trigonometry', name: 'Trigonometry', parent: 'geometry' }
];

/** Topic slugs for the first AoPS wiki category of a page. Maintenance categories map to nothing. */
export function topicsOfTag(tag: string | null | undefined): string[] {
	if (!tag) return [];
	if (/Number_Theory/.test(tag)) return ['number-theory'];
	if (/Probability/.test(tag)) return ['combinatorics/probability'];
	if (/Trigonometry/.test(tag)) return ['geometry/trigonometry'];
	if (/Logic/.test(tag)) return ['combinatorics/logic'];
	if (/Combinatorics|Set_Theory/.test(tag)) return ['combinatorics'];
	if (/Geometry|Triangle/.test(tag)) return ['geometry'];
	if (/Algebra|Prealgebra|Rate_Problems|Complex_numbers/.test(tag)) return ['algebra'];
	return [];
}
