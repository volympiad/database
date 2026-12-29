/**
 * The legacy export: one JSON object per line, one file per table of the old production
 * database. The files are untrusted input, so every row is checked here, where it is read, and
 * the rest of the builder works on rows that are known to have the shape below. Only the fields
 * the builder uses are checked and kept.
 */

export interface LegacyOrganisation {
	id: string;
	slug: string;
	title: string;
	common_title: string;
}

export interface LegacyCollection extends LegacyOrganisation {
	/** Id of its organisation. */
	organization: string;
}

export interface LegacySource {
	id: string;
	/** `{COLLECTION}-{YEAR}[-{PAPER}]`, e.g. `AMC10-2018-A`. */
	slug: string;
	/** Id of its collection. */
	collection: string;
}

export interface LegacyAnswer {
	/** `select:single` or `number:integer`. */
	type: string;
	value: string;
	choices?: string[];
}

export interface LegacyProblem {
	id: string;
	slug: string;
	/** The problem number as text. */
	title: string;
	/** Id of its source. */
	source: string;
	/** AoPS wiki HTML. */
	content: string | null;
	created_at: string;
	answer: LegacyAnswer | null;
	metadata: {
		/** First wiki category of the page. */
		tags: string | null;
		difficulty: number | null;
		source_href: string | null;
	} | null;
}

/** The four tables the builder reads. */
export interface LegacyExport {
	organisations: LegacyOrganisation[];
	collections: LegacyCollection[];
	sources: LegacySource[];
	problems: LegacyProblem[];
}

type Fields = Record<string, unknown>;

function object(value: unknown, what: string): Fields {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		throw new Error(`${what} must be an object`);
	}
	return value as Fields;
}

function string(fields: Fields, name: string): string {
	const value = fields[name];
	if (typeof value !== 'string') throw new Error(`"${name}" must be a string`);
	return value;
}

/** A field that may be absent or `null`; both read as `null`. */
function optionalString(fields: Fields, name: string): string | null {
	const value = fields[name];
	if (value === undefined || value === null) return null;
	if (typeof value !== 'string') throw new Error(`"${name}" must be a string or null`);
	return value;
}

function optionalNumber(fields: Fields, name: string): number | null {
	const value = fields[name];
	if (value === undefined || value === null) return null;
	if (typeof value !== 'number') throw new Error(`"${name}" must be a number or null`);
	return value;
}

export function legacyOrganisation(value: unknown): LegacyOrganisation {
	const row = object(value, 'row');
	return {
		id: string(row, 'id'),
		slug: string(row, 'slug'),
		title: string(row, 'title'),
		common_title: string(row, 'common_title')
	};
}

export function legacyCollection(value: unknown): LegacyCollection {
	return {
		...legacyOrganisation(value),
		organization: string(object(value, 'row'), 'organization')
	};
}

export function legacySource(value: unknown): LegacySource {
	const row = object(value, 'row');
	return {
		id: string(row, 'id'),
		slug: string(row, 'slug'),
		collection: string(row, 'collection')
	};
}

function legacyAnswer(value: unknown): LegacyAnswer {
	const answer = object(value, '"answer"');
	const { choices } = answer;
	if (
		choices !== undefined &&
		!(Array.isArray(choices) && choices.every((choice) => typeof choice === 'string'))
	) {
		throw new Error('"answer.choices" must be a list of strings');
	}
	return {
		type: string(answer, 'type'),
		value: string(answer, 'value'),
		...(choices === undefined ? {} : { choices })
	};
}

export function legacyProblem(value: unknown): LegacyProblem {
	const row = object(value, 'row');
	const metadata = row.metadata == null ? null : object(row.metadata, '"metadata"');
	return {
		id: string(row, 'id'),
		slug: string(row, 'slug'),
		title: string(row, 'title'),
		source: string(row, 'source'),
		content: optionalString(row, 'content'),
		created_at: string(row, 'created_at'),
		answer: row.answer == null ? null : legacyAnswer(row.answer),
		metadata: metadata && {
			tags: optionalString(metadata, 'tags'),
			difficulty: optionalNumber(metadata, 'difficulty'),
			source_href: optionalString(metadata, 'source_href')
		}
	};
}

/**
 * The rows of one table. `text` is the content of `file`; blank lines are skipped. A line that
 * is not JSON or not a row of the table is an error that names the file and the line.
 */
export function parseJsonl<T>(text: string, file: string, guard: (value: unknown) => T): T[] {
	const rows: T[] = [];
	text.split('\n').forEach((line, index) => {
		if (line.trim() === '') return;
		try {
			rows.push(guard(JSON.parse(line)));
		} catch (cause) {
			const reason = cause instanceof Error ? cause.message : String(cause);
			throw new Error(`${file}:${index + 1}: ${reason}`, { cause });
		}
	});
	return rows;
}
