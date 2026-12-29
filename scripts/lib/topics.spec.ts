import { describe, expect, it } from 'vitest';
import { TOPICS, topicsOfTag } from './topics.ts';

describe('topicsOfTag', () => {
	it('maps wiki categories to topics and ignores maintenance categories', () => {
		expect(topicsOfTag('Introductory_Algebra_Problems')).toEqual(['algebra']);
		expect(topicsOfTag('Intermediate_Number_Theory_Problems')).toEqual(['number-theory']);
		expect(topicsOfTag('Introductory_Probability_Problems')).toEqual(['combinatorics/probability']);
		expect(topicsOfTag('3D_Geometry_Problems')).toEqual(['geometry']);
		expect(topicsOfTag('Image_needed')).toEqual([]);
		expect(topicsOfTag(null)).toEqual([]);
	});

	it('names only topics of the tree', () => {
		const slugs = new Set(TOPICS.map((topic) => topic.slug));
		for (const tag of [
			'Number_Theory',
			'Probability',
			'Trigonometry',
			'Logic',
			'Set_Theory',
			'Triangle',
			'Rate_Problems'
		]) {
			const [topic] = topicsOfTag(tag);
			expect(slugs.has(topic), tag).toBe(true);
		}
		// and every subtopic hangs under a subject that exists
		for (const topic of TOPICS) {
			if (topic.parent !== null) expect(slugs.has(topic.parent), topic.slug).toBe(true);
		}
	});
});
