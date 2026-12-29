/**
 * The boundary between the database and the types of the seam. A query's rows are `unknown` until
 * `readRows` has checked every column, so a changed view or a wrong cast fails here, with the name
 * of the query and the column, and not as `undefined` on a page.
 */

/** Checks one value; throws `Mismatch` when it is not what it must be. */
export type Reader<T> = (value: unknown) => T;

class Mismatch extends Error {
	/** Where inside a nested value the mismatch is, outermost first. */
	path: string[] = [];
}

const mismatch = (expected: string, value: unknown) =>
	new Mismatch(`expected ${expected}, got ${value === null ? 'null' : typeof value}`);

/** Runs a reader on a part of a value, so that an error says which part. */
function inside<T>(step: string, read: () => T): T {
	try {
		return read();
	} catch (cause) {
		if (cause instanceof Mismatch) cause.path.unshift(step);
		throw cause;
	}
}

export const text: Reader<string> = (value) => {
	if (typeof value !== 'string') throw mismatch('text', value);
	return value;
};

export const flag: Reader<boolean> = (value) => {
	if (typeof value !== 'boolean') throw mismatch('a boolean', value);
	return value;
};

/** `integer` and `float8`; the driver returns `bigint` and `numeric` as text, so queries cast them. */
export const number: Reader<number> = (value) => {
	if (typeof value !== 'number' || !Number.isFinite(value)) throw mismatch('a number', value);
	return value;
};

export const nullable =
	<T>(read: Reader<T>): Reader<T | null> =>
	(value) =>
		value === null ? null : read(value);

export const listOf =
	<T>(read: Reader<T>): Reader<T[]> =>
	(value) => {
		if (!Array.isArray(value)) throw mismatch('a list', value);
		return value.map((item: unknown, index) => inside(String(index), () => read(item)));
	};

export const oneOf =
	<const T extends string>(...allowed: readonly T[]): Reader<T> =>
	(value) => {
		const found = allowed.find((candidate) => candidate === value);
		if (found === undefined) throw mismatch(`one of ${allowed.join(', ')}`, value);
		return found;
	};

type Shape = Record<string, Reader<unknown>>;
type Read<S extends Shape> = { [K in keyof S]: ReturnType<S[K]> };

/** An object with these fields; others are dropped. */
export const record =
	<S extends Shape>(shape: S): Reader<Read<S>> =>
	(value) => {
		if (typeof value !== 'object' || value === null) throw mismatch('an object', value);
		const fields = value as Record<string, unknown>;
		return Object.fromEntries(
			Object.entries(shape).map(([key, read]) => [key, inside(key, () => read(fields[key]))])
		) as Read<S>;
	};

/** The rows of a query, checked. `query` names it in the error. */
export function readRows<S extends Shape>(
	query: string,
	rows: Iterable<unknown>,
	shape: S
): Read<S>[] {
	const read = record(shape);
	return Array.from(rows, (row, index) => {
		try {
			return read(row);
		} catch (cause) {
			if (!(cause instanceof Mismatch)) throw cause;
			throw new Error(
				`Query "${query}", row ${index + 1}, ${cause.path.join('.')}: ${cause.message}`,
				{ cause }
			);
		}
	});
}

/** The one row of a query that always has one. */
export function readRow<S extends Shape>(
	query: string,
	rows: Iterable<unknown>,
	shape: S
): Read<S> {
	const read = readRows(query, rows, shape);
	if (read.length !== 1) throw new Error(`Query "${query}" gave ${read.length} rows, expected 1`);
	return read[0];
}
