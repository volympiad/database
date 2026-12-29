import { describe, expect, it } from 'vitest';
import { compareKeys, decodeCursor, encodeCursor, paginate } from './keyset.ts';

describe('cursor codec', () => {
	it('round-trips a cursor through a URL-safe string', () => {
		const cursor = { s: 'hardest', d: 'p', k: [0, -5.5, 12] } as const;
		const text = encodeCursor({ ...cursor, k: [...cursor.k] });
		expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
		expect(decodeCursor(text)).toEqual(cursor);
	});

	it('decodes anything that is not a cursor to null', () => {
		const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
		for (const text of [
			null,
			undefined,
			'',
			'garbage',
			'!!!',
			encode(null),
			encode([]),
			encode({}),
			// a sort order that does not exist
			encode({ s: 'random', d: 'n', k: [1] }),
			encode({ s: 'constructor', d: 'n', k: [1] }),
			encode({ s: 'newest', d: 'x', k: [1] }),
			encode({ s: 'newest', d: 'n', k: 1 }),
			encode({ s: 'newest', d: 'n', k: ['1'] }),
			encode({ s: 'newest', d: 'n', k: [null] })
		]) {
			expect(decodeCursor(text), String(text)).toBeNull();
		}
	});
});

describe('compareKeys', () => {
	it('orders keys part by part, a shorter key before its extensions', () => {
		expect(compareKeys([1, 2], [1, 3])).toBeLessThan(0);
		expect(compareKeys([2], [1, 9])).toBeGreaterThan(0);
		expect(compareKeys([1, 2], [1, 2])).toBe(0);
		expect(compareKeys([1], [1, 0])).toBeLessThan(0);
	});
});

describe('paginate', () => {
	const matches = [3, 1, 4, 0, 2].map((n) => ({ key: [n], name: `row ${n}` }));
	const names = (page: { items: { name: string }[] }) => page.items.map((item) => item.name);

	it('sorts by key and leaves the list it was given alone', () => {
		const page = paginate(matches, 'newest', { limit: 2 });
		expect(names(page)).toEqual(['row 0', 'row 1']);
		expect(page.total).toBe(5);
		expect(page.cursor).toBeNull();
		expect(page.prevCursor).toBeNull();
		expect(decodeCursor(page.nextCursor)).toEqual({ s: 'newest', d: 'n', k: [1] });
		expect(matches.map((match) => match.key[0])).toEqual([3, 1, 4, 0, 2]);
	});

	it('cuts the page after a key, and the page before one', () => {
		const after = paginate(matches, 'newest', {
			cursor: encodeCursor({ s: 'newest', d: 'n', k: [1] }),
			limit: 2
		});
		expect(names(after)).toEqual(['row 2', 'row 3']);
		expect(decodeCursor(after.cursor)).toEqual({ s: 'newest', d: 'n', k: [1] });
		expect(decodeCursor(after.prevCursor)).toEqual({ s: 'newest', d: 'p', k: [2] });

		const before = paginate(matches, 'newest', {
			cursor: encodeCursor({ s: 'newest', d: 'p', k: [4] }),
			limit: 2
		});
		expect(names(before)).toEqual(['row 2', 'row 3']);
		// the same page has the same address, whichever way it was reached
		expect(before.cursor).toBe(after.cursor);
	});

	it('ignores a cursor made for another sort order', () => {
		const page = paginate(matches, 'oldest', {
			cursor: encodeCursor({ s: 'newest', d: 'n', k: [1] }),
			limit: 2
		});
		expect(names(page)).toEqual(['row 0', 'row 1']);
		expect(page.cursor).toBeNull();
	});

	it('uses the default page size when none is asked for, and at most the largest', () => {
		const many = Array.from({ length: 120 }, (_, n) => ({ key: [n] }));
		expect(paginate(many, 'newest').items).toHaveLength(20);
		expect(paginate(many, 'newest', { limit: 500 }).items).toHaveLength(50);
		expect(paginate(many, 'newest', { limit: Number.NaN }).items).toHaveLength(1);
	});
});
