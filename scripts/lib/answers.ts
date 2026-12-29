/** Legacy answer keys to the `Answer` of the data model. */
import type { Answer } from '../../src/lib/vodb-model.ts';
import type { LegacyAnswer } from './legacy.ts';

/** Decimal digits with an optional sign: the only spelling of an integer key that is accepted. */
const INTEGER = /^-?\d+$/;

/**
 * The legacy key as an `Answer`; `null` when the row has none. An integer key that is not an
 * integer is an error, never a guess: the caller names the row.
 */
export function convertAnswer(legacy: LegacyAnswer | null): Answer | null {
	if (!legacy || !legacy.value) return null;
	const noteMatch = legacy.value.match(/\((?:note:\s*)?([\s\S]+)\)\s*$/i);
	const note = noteMatch ? noteMatch[1].trim().replace(/\.$/, '') : null;
	const key = legacy.value.replace(/\([\s\S]*\)\s*$/, '');
	const split = (separator: RegExp) =>
		key
			.split(separator)
			.map((value) => value.trim())
			.filter(Boolean);
	if (legacy.type.startsWith('select')) {
		return {
			type: 'select:single',
			accepted: split(/\s+or\s+|,/).map((value) => value.toUpperCase()),
			choices: (legacy.choices ?? ['a', 'b', 'c', 'd', 'e']).map((choice) => choice.toUpperCase()),
			note
		};
	}
	if (legacy.type.startsWith('number:integer')) {
		// not split on commas: "1,000" is one number written with a separator, and is refused
		const values = split(/\s+or\s+/);
		const invalid = values.find((value) => !INTEGER.test(value));
		if (invalid !== undefined) {
			throw new Error(`integer answer key ${JSON.stringify(invalid)} is not an integer`);
		}
		return {
			type: 'number:integer',
			accepted: values.map((value) => String(Number.parseInt(value, 10))),
			choices: null,
			note
		};
	}
	return { type: 'text:free', accepted: split(/\s+or\s+|,/), choices: null, note };
}
