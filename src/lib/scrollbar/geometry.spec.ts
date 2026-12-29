import { describe, expect, it } from 'vitest';
import { beforeAt, rangeOf, thumbOn } from './geometry.ts';

const view = (before: number, content = 4000) => ({ visible: 800, content, before });

describe('the thumb', () => {
	it('is as long, on its track, as what is seen is in the content', () => {
		expect(thumbOn(800, view(0))).toEqual({ length: 160, start: 0 });
		expect(thumbOn(400, view(0))).toEqual({ length: 80, start: 0 });
	});
	it('goes from one end of the track to the other', () => {
		expect(thumbOn(800, view(1600)).start).toBe(320);
		expect(thumbOn(800, view(3200)).start).toBe(640);
	});
	it('stays on the track when the browser bounces', () => {
		expect(thumbOn(800, view(-50)).start).toBe(0);
		expect(thumbOn(800, view(3300)).start).toBe(640);
	});
	it('can be grabbed in a very long page, and still reaches the end', () => {
		const thumb = thumbOn(800, view(1e6 - 800, 1e6));
		expect(thumb.length).toBe(32);
		expect(thumb.start + thumb.length).toBe(800);
	});
	it('has room to move on a very short track', () => {
		expect(thumbOn(20, view(0)).length).toBe(10);
	});
	it('fills the track when there is nothing to scroll', () => {
		expect(thumbOn(800, view(0, 800))).toEqual({ length: 800, start: 0 });
		expect(thumbOn(800, view(0, 500))).toEqual({ length: 800, start: 0 });
	});
});

describe('moving the thumb', () => {
	it.each([0, 1, 777, 3200])('is the inverse of placing it: %i', (before) => {
		const { start } = thumbOn(640, view(before));
		expect(beforeAt(start, 640, view(0))).toBeCloseTo(before);
	});
	it('ends where the content ends', () => {
		expect(beforeAt(-10, 800, view(100))).toBe(0);
		expect(beforeAt(9999, 800, view(100))).toBe(rangeOf(view(100)));
	});
	it('goes nowhere when there is nothing to scroll', () => {
		expect(beforeAt(50, 800, view(0, 800))).toBe(0);
	});
});
