import { describe, expect, it, vi } from 'vitest';
import { cached } from './cached.ts';

describe('cached', () => {
	it('loads once until the time is up', async () => {
		let time = 0;
		const load = vi.fn(async () => time);
		const read = cached(load, 100, () => time);
		expect(await Promise.all([read(), read()])).toEqual([0, 0]);
		time = 99;
		expect(await read()).toBe(0);
		expect(load).toHaveBeenCalledTimes(1);
	});

	// was: every five minutes a request waited a second for the names of all contests
	it('answers with what it has while it loads again, once for all who ask', async () => {
		let time = 0;
		const loads: ((value: string) => void)[] = [];
		const read = cached(
			() => new Promise<string>((resolve) => loads.push(resolve)),
			100,
			() => time
		);
		const first = read();
		loads[0]('old');
		expect(await first).toBe('old');
		time = 100;
		expect(await Promise.all([read(), read()])).toEqual(['old', 'old']);
		expect(loads).toHaveLength(2);
		loads[1]('new');
		await vi.waitFor(async () => expect(await read()).toBe('new'));
		expect(loads).toHaveLength(2);
	});

	it('does not keep the failure of the first load', async () => {
		const load = vi.fn<() => Promise<string>>();
		load.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce('up');
		const read = cached(load, 100);
		await expect(read()).rejects.toThrow('down');
		expect(await read()).toBe('up');
	});

	it('keeps what it has when a later load fails, says so, and tries again', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		let time = 0;
		const load = vi.fn<() => Promise<string>>();
		load
			.mockResolvedValueOnce('old')
			.mockRejectedValueOnce(new Error('down'))
			.mockResolvedValueOnce('new');
		const read = cached(load, 100, () => time);
		await read();
		time = 100;
		expect(await read()).toBe('old');
		await vi.waitFor(() => expect(logged).toHaveBeenCalledOnce());
		expect(await read()).toBe('old');
		expect(load).toHaveBeenCalledTimes(2);
		time = 200;
		await read();
		await vi.waitFor(async () => expect(await read()).toBe('new'));
		logged.mockRestore();
	});
});
