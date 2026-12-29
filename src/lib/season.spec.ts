import { expect, it } from 'vitest';
import { seasonOf, withoutSeason } from './season.ts';

it('tells the season a paper is named after from the rest of its name', () => {
	const read = (paper: string | null) => [seasonOf(paper), withoutSeason(paper)];
	expect(read('2025/26 Final Grade 9')).toEqual(['2025/26', 'Final Grade 9']);
	expect(read('2015/2016')).toEqual(['2015/2016', null]);
	expect(read('Fall A')).toEqual([null, 'Fall A']);
	expect(read('2025/26-Final')).toEqual([null, '2025/26-Final']);
	expect(read(null)).toEqual([null, null]);
});
