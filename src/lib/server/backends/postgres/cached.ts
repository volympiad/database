/**
 * Keeps the answer of a slow query that is the same for every request. After `ttlMs` it is loaded
 * again beside the requests, which get the last answer until the new one is there: nobody waits for
 * it, and while the database is away or a load fails, what is known stays. Only the first load is
 * waited for; concurrent first loads share it, and its failure is not kept, so the next caller tries
 * again.
 */
export function cached<T>(
	load: () => Promise<T>,
	ttlMs: number,
	now: () => number = Date.now
): () => Promise<T> {
	let entry: { value: Promise<T>; expires: number } | undefined;

	function loadFirst(): Promise<T> {
		const value = load();
		const first = { value, expires: now() + ttlMs };
		entry = first;
		value.catch(() => {
			if (entry === first) entry = undefined;
		});
		return value;
	}

	async function renew(): Promise<void> {
		try {
			const value = await load();
			entry = { value: Promise.resolve(value), expires: now() + ttlMs };
		} catch (cause) {
			console.error('[vodb] the numbers of the catalogue could not be renewed:', cause);
		}
	}

	return () => {
		if (!entry) return loadFirst();
		if (now() >= entry.expires) {
			// the next try is a whole term later, also when this one fails
			entry.expires = now() + ttlMs;
			void renew();
		}
		return entry.value;
	};
}
