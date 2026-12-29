/**
 * Fills `vodb.statement_renders`: every statement a published problem shows, as HTML. The rendering
 * is ../vodb-admin/render, run as a program over JSON lines; this module only carries texts to it.
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Sql } from 'postgres';
import {
	listOf,
	nullable,
	readRows,
	record,
	text
} from '../../src/lib/server/backends/postgres/row.ts';
import { unwrapSentence } from './sentence-options.ts';

const RENDERER_DIR = resolve(import.meta.dirname, '../../../vodb-admin/render');

/** Written in one statement; a page of HTML is some 50 kB. */
const BATCH = 200;

interface Statement {
	id: string;
	body: string;
	options: { label: string; body: string | null }[];
}

interface Rendered {
	id: string;
	html: string;
}

/** Identifies the renderer by its code and its locked dependencies. */
function rendererId(): string {
	const hash = createHash('sha256');
	const files = readdirSync(join(RENDERER_DIR, 'src'), { recursive: true, encoding: 'utf8' })
		.filter((file) => file.endsWith('.ts'))
		.map((file) => join('src', file))
		.sort();
	for (const file of [...files, 'package-lock.json']) {
		hash.update(`${file}\n`).update(readFileSync(join(RENDERER_DIR, file)));
	}
	return hash.digest('hex');
}

/** Runs the renderer over `rows`; the results come in the same order. */
async function render(
	rows: { id: string; source: string; inline: boolean }[]
): Promise<Rendered[]> {
	const child = spawn(process.execPath, [join(RENDERER_DIR, 'src/cli.ts')], {
		stdio: ['pipe', 'pipe', 'pipe']
	});
	const exit = new Promise<number | null>((done, fail) => {
		child.on('error', fail);
		child.on('close', done);
	});
	const collect = async (stream: AsyncIterable<Buffer>) => {
		const chunks: Buffer[] = [];
		for await (const chunk of stream) chunks.push(chunk);
		return Buffer.concat(chunks).toString('utf8');
	};
	const output = Promise.all([collect(child.stdout), collect(child.stderr)]);
	child.stdin.end(rows.map((row) => `${JSON.stringify(row)}\n`).join(''));
	const [[out, err], code] = await Promise.all([output, exit]);

	const results = out
		.split('\n')
		.filter(Boolean)
		.map((line) => JSON.parse(line) as unknown);
	// a row that failed has `error` in place of a result, and the exit code says that there is one
	const failed = results.filter(
		(row) => typeof row === 'object' && row !== null && ('error' in row || hasErrors(row))
	);
	if (failed.length > 0) {
		throw new Error(
			`${failed.length} texts did not render: ${JSON.stringify(failed[0]).slice(0, 500)}`
		);
	}
	if (code !== 0) throw new Error(`The renderer exited with ${code}: ${err.slice(-1000)}`);
	if (results.length !== rows.length) {
		throw new Error(`The renderer answered ${results.length} of ${rows.length} texts.`);
	}
	return readRows('renderer output', results, { id: text, html: text });
}

const hasErrors = (row: object) =>
	'errors' in row && Array.isArray(row.errors) && row.errors.length > 0;

/**
 * Renders what is missing or was made from another text or by another renderer. Returns how many
 * statements were rendered and how many were up to date.
 */
export async function renderStatements(sql: Sql): Promise<{ rendered: number; upToDate: number }> {
	const rows = await sql`
		select s.id, s.body, r.input_sha256::text as rendered_from,
		       (select coalesce(jsonb_agg(jsonb_build_object('label', o.label, 'body', o.body)
		                                  order by p.ordinal, o.label), '[]')
		        from vodb.statement_options o
		        left join vodb.problem_options p on p.problem_id = o.problem_id and p.label = o.label
		        where o.statement_id = s.id) as options
		from vodb.statements s
		join vodb.problems q on q.id = s.problem_id and q.status = 'published'
		left join vodb.statement_renders r on r.statement_id = s.id
		where s.status = 'current'
		order by s.id`;
	const statements = readRows('statements to render', rows, {
		id: text,
		body: text,
		rendered_from: nullable(text),
		options: listOf(record({ label: text, body: nullable(text) }))
	});
	const renderer = rendererId();
	const fingerprint = (statement: Statement) =>
		createHash('sha256')
			.update(
				JSON.stringify([
					renderer,
					statement.options.map((option) => option.label),
					sourcesOf(statement)
				])
			)
			.digest('hex');
	const stale = statements.filter(
		(statement) => statement.rendered_from !== fingerprint(statement)
	);

	for (let start = 0; start < stale.length; start += BATCH) {
		const batch = stale.slice(start, start + BATCH);
		const html = new Map(
			(await render(batch.flatMap(sourcesOf))).map((result) => [result.id, result.html])
		);
		await sql`
			insert into vodb.statement_renders ${sql(
				batch.map((statement) => ({
					statement_id: statement.id,
					html: html.get(statement.id)!,
					options: sql.json(
						statement.options.map(({ label }) => ({
							label,
							html: html.get(`${statement.id} ${label}`) ?? null
						}))
					),
					input_sha256: fingerprint(statement)
				}))
			)}
			on conflict (statement_id) do update
			set html = excluded.html, options = excluded.options, input_sha256 = excluded.input_sha256`;
	}
	return { rendered: stale.length, upToDate: statements.length - stale.length };
}

/** The texts of a statement: its body, and every option that has one. */
function sourcesOf({ id, body, options }: Statement) {
	// a stored body names a figure `figure:KEY`, the renderer calls every picture `asset:ID`
	const source = (markdown: string) => markdown.replaceAll('](figure:', '](asset:');
	return [
		{ id, source: source(body), inline: false },
		...options.flatMap((option) =>
			option.body === null
				? []
				: [
						{
							id: `${id} ${option.label}`,
							source: unwrapSentence(source(option.body)),
							inline: true
						}
					]
		)
	];
}
