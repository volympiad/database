/** The Postgres backend against a real server; run by `npm run test:postgres`. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres, { type Sql } from 'postgres';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import {
	connectLocal,
	createDatabase,
	dropDatabase,
	localUrl,
	type LocalDatabase
} from '../../../../scripts/lib/local-postgres.ts';
import { describeVodbBackend } from './contract.ts';
import type { FixtureData } from './fixture-format.ts';
import { formulaKey, formulasOf } from './formula-key.ts';
import { ONE_FORMULA } from './formula-key.testdata.ts';
import { idOf, partlyPlacedData, SECRET, testData } from './fixture.testdata.ts';
import { decodeCursor, encodeCursor } from './keyset.ts';
import { createPostgresBackend, type PostgresBackend } from './postgres.ts';
import { loadProfile, loadSources } from './postgres/catalogue.ts';
import { reaching } from './postgres/connection.ts';
import { loadTestData } from './postgres/load-testdata.ts';
import { searchProblems } from './postgres/search.ts';
import { BackendUnavailable, SearchTooLong } from './unavailable.ts';

const FIGURE = 'a'.repeat(64);
const figureStore = mkdtempSync(join(tmpdir(), 'vodb-figures-'));
writeFileSync(join(figureStore, FIGURE), '<svg xmlns="http://www.w3.org/2000/svg"/>');

const databases: LocalDatabase[] = [];
const backends: PostgresBackend[] = [];
/**
 * Those the running test has made, `null` between tests. They are closed after it: each has a pool,
 * and together they would take every connection the server has.
 */
let ofTest: PostgresBackend[] | null = null;

beforeEach(() => {
	ofTest = [];
});
afterEach(async () => {
	const made = ofTest ?? [];
	ofTest = null;
	await Promise.all(made.map((backend) => backend.close()));
});
afterAll(async () => {
	await Promise.all(backends.map((backend) => backend.close()));
	for (const database of databases) await dropDatabase(database);
	rmSync(figureStore, { recursive: true, force: true });
});

/** A database of its own holding `data`, changed by `change` before the read model is refreshed. */
async function databaseWith(
	data: FixtureData,
	change?: (sql: Sql) => Promise<unknown>
): Promise<LocalDatabase> {
	const template = inject('template');
	const database: LocalDatabase = `${template}_${databases.length}`;
	databases.push(database);
	await createDatabase(database, template);
	const sql = connectLocal(database);
	try {
		await loadTestData(sql, data);
		if (change) {
			await change(sql);
			await sql`select vodb.refresh_read_model()`;
		}
	} finally {
		await sql.end();
	}
	return database;
}

async function backendOn(database: LocalDatabase): Promise<PostgresBackend> {
	const backend = await createPostgresBackend({
		url: localUrl(database, 'site'),
		figureStore
	});
	(ofTest ?? backends).push(backend);
	return backend;
}

describe('the Postgres backend keeps the contract', () => {
	describeVodbBackend(async (data) => backendOn(await databaseWith(data)));
});

// What follows is true of this backend only.
describe('on the test data', () => {
	let database: LocalDatabase;
	let db: PostgresBackend;
	beforeAll(async () => {
		database = await databaseWith(testData(), async (sql) => {
			// options of p1, a retired name of a paper and of a competition
			await sql`
				update vodb.statement_renders set options = '[{"label": "A", "html": "<b>1</b>"}]'
				where statement_id = (select id from vodb.statements where problem_id = ${idOf('p1')})`;
			await sql`
				insert into vodb.slug_redirects (slug, source_id)
				select 'OLD-PAPER', id from vodb.sources where slug_key = 'amc10-2018-a'`;
			await sql`
				insert into vodb.slug_redirects (slug, collection_id)
				select 'OLD-NAME', id from vodb.collections where slug_key = 'amc10'`;
		});
		db = await backendOn(database);
	});

	it('leads to the official solution, and else to one it names by its site', async () => {
		expect((await db.getProblem('amc12-2018-a-1'))!.solutionLink).toBeNull();
		const link = (url: string, title: string | null) => (sql: Sql) =>
			sql`
				insert into vodb.links (problem_id, kind, url, title, import_record_id)
				select problem_id, 'solution', ${url}, ${title}, import_record_id
				from vodb.statements where problem_id = ${idOf('p2')} limit 1`;
		const byUrl = link('https://www.a.example/1.pdf', 'Solutions (PDF)');
		const official = link('https://b.example/1.pdf', 'Official solution');
		const alone = await backendOn(await databaseWith(testData(), byUrl));
		expect((await alone.getProblem('amc12-2018-a-1'))!.solutionLink).toEqual({
			url: 'https://www.a.example/1.pdf',
			label: 'Solution at a.example'
		});
		const both = await backendOn(
			await databaseWith(testData(), async (sql) => {
				await byUrl(sql);
				await official(sql);
			})
		);
		expect((await both.getProblem('amc12-2018-a-1'))!.solutionLink).toEqual({
			url: 'https://b.example/1.pdf',
			label: 'Official solution'
		});
	});

	it('gives the answer options with the text to copy, in printed order', async () => {
		const labelled = await databaseWith(testData(), async (sql) => {
			// options are frozen with their statement once it is current
			const [{ id }] = await sql`
				insert into vodb.statements (problem_id, language, text_kind, origin, body, status,
				                             rights_id, copy_rights_id, import_record_id)
				select problem_id, 'fr', 'translation', origin, 'Trouver $x+y$.', 'candidate',
				       rights_id, copy_rights_id, import_record_id
				from vodb.statements where problem_id = ${idOf('p1')} returning id`;
			await sql`
				insert into vodb.statement_options (statement_id, problem_id, label, body)
				select ${id}, ${idOf('p1')}, option.label, option.body
				from (values ('B', '$2$'), ('C', null), ('A', '$1$'), ('D', '$4$'), ('E', '$5$'))
				     option(label, body)`;
			await sql`update vodb.statements set status = 'current' where id = ${id}`;
		});
		const source = await (await backendOn(labelled)).getSource('amc10-2018-a-1', 'fr');
		expect(source).toEqual({
			body: 'Trouver $x+y$.',
			options: [
				{ label: 'A', body: '$1$' },
				{ label: 'B', body: '$2$' },
				{ label: 'C', body: null },
				{ label: 'D', body: '$4$' },
				{ label: 'E', body: '$5$' }
			]
		});
	});

	it('gives the time of each day of an olympiad', async () => {
		const olympiad = async (second: number | null) => {
			const timed = await databaseWith(
				testData(),
				// the later day first; the third counts its problems anew, and so is a paper of its own
				(sql) => sql`
					insert into vodb.sources (parent_id, kind, segment, name, ordinal, restarts_numbering,
					                          duration_minutes, duration_basis, slug, common_title, origin)
					select paper.id, 'day', 'Day' || n, 'Day ' || n, n, n = 3, minutes, basis::vodb.duration_basis,
					       'derived', 'derived', 'source'
					from vodb.sources paper,
					     (values (2, ${second}::integer, ${second && 'usual'}), (1, 270, 'official'), (3, 60, null))
					     day (n, minutes, basis)
					where paper.slug_key = 'amc10-2018-a'`
			);
			const { time, days } = (await (await backendOn(timed)).getContest('amc10-2018-a'))!;
			return { time, days };
		};
		const first = { name: 'Day 1', time: { minutes: 270, isOfficial: true } };
		expect(await olympiad(240)).toEqual({
			time: null,
			days: [first, { name: 'Day 2', time: { minutes: 240, isOfficial: false } }]
		});
		expect(await olympiad(null)).toEqual({
			time: null,
			days: [first, { name: 'Day 2', time: null }]
		});
	});

	it('has the difficulty that the importer or somebody by hand has given a problem', async () => {
		const rated = await databaseWith(partlyPlacedData(), async (sql) => {
			await sql`
				insert into vodb.difficulty_bands
					(collection_id, papers, year_from, year_to, per, bands, basis, source_url)
				select id, 'B', 2000, 2026, 'paper', '{"(1,3,2,3)","(4,,4,6)"}', 'ratings', 'https://source.example'
				from vodb.collections where slug_key = 'amc10'`;
			await sql`select vodb.rate_problems()`;
			// a number that somebody has set by hand
			await sql`update vodb.problems set difficulty = 9 where id = ${idOf('f8')}`;
		});
		const backend = await backendOn(rated);
		const difficultyOf = async (slug: string) => (await backend.getProblem(slug))!.difficulty;
		expect(await difficultyOf('amc10-2019-b-3')).toBe(3);
		// without a number it is the middle of the paper
		expect(await difficultyOf('OLD-U1')).toBe(4);
		expect(await difficultyOf('amc10-2019-b-8')).toBe(9);
		// of a paper that the table does not have
		expect(await difficultyOf('amc12-2018-a-1')).toBeNull();
	});

	// was: a problem named the labels it came with as well, and was not in the lists of those topics
	it('names the topics of a reading alone, in its order, and is in the list of each', async () => {
		const read = await databaseWith(testData(), async (sql) => {
			const [{ rights }] = await sql`
				insert into vodb.rights (slug, title, display, is_certain)
				values ('own-terms', 'Our own', 'full', false) returning id as rights`;
			await sql`
				insert into vodb.datasets (slug, title, kind, rights_id)
				values ('own-readings', 'Our readings', 'editorial', ${rights})`;
			await sql`
				with record as (
					insert into vodb_private.import_records (dataset_id, external_id, content_hash, importer)
					select id, 'reading of p1', ${'a'.repeat(64)}, 'test' from vodb.datasets
					where slug = 'own-readings' returning id)
				insert into vodb.problem_topics
					(problem_id, topic_id, import_record_id, origin, copy_rights_id, ordinal)
				select ${idOf('p1')}, topics.id, record.id, 'machine', ${rights}, place.ordinal
				from record, (values ('number-theory', 1), ('geometry', 2)) place (slug, ordinal)
				join vodb.topics using (slug)`;
		});
		const backend = await backendOn(read);
		const problem = (await backend.getProblem('amc10-2018-a-1'))!;
		const slugsOf = (named: { slug: string }[]) => named.map(({ slug }) => slug);
		expect(slugsOf(problem.topics)).toEqual(['number-theory', 'geometry']);
		expect(slugsOf(problem.subjects)).toEqual(['number-theory', 'geometry']);
		const isListed = async (topic: string) =>
			(await backend.searchProblems({ topics: [topic] })).items.some(({ id }) => id === problem.id);
		expect(await isListed('geometry')).toBe(true);
		expect(await isListed('algebra')).toBe(false);
	});

	it('shows the answer options below the statement', async () => {
		expect((await db.getProblem('amc10-2018-a-1'))!.statementHtml).toBe(
			'<p>Find the sum $x+y$ of two numbers.</p><ul class="vo-options"><li>' +
				'<span class="vo-option-label">(A)</span><div><b>1</b></div></li></ul>'
		);
	});

	it('points a figure at its file, and serves that file and no other', async () => {
		const { statementHtml } = (await db.getProblem('amc12-2018-a-1'))!;
		expect(statementHtml).toContain(`<img src="/assets/${FIGURE}.svg" alt="Diagram"`);
		const asset = (await db.readAsset(`${FIGURE}.svg`))!;
		expect(asset.contentType).toBe('image/svg+xml');
		expect(new TextDecoder().decode(asset.body)).toContain('<svg');
		expect(await db.readAsset(`${FIGURE}.png`)).toBeNull();
		expect(await db.readAsset(`${'b'.repeat(64)}.svg`)).toBeNull();
	});

	it('leads a retired name to the paper or competition that had it', async () => {
		expect((await db.getContest('old-paper'))!.slug).toBe('amc10-2018-a');
		expect((await db.getCompetition('OLD-NAME'))!.slug).toBe('amc10');
	});

	it('answers a well-formed cursor that leads to no page with the first page', async () => {
		const newest = { sort: 'newest' } as const;
		const first = await db.searchProblems(newest, { limit: 5 });
		const key = decodeCursor(first.nextCursor)!.k;
		expect(key).toHaveLength(2);
		for (const cursor of [
			encodeCursor({ s: 'newest', d: 'n', k: [999_999, 0] }),
			encodeCursor({ s: 'newest', d: 'n', k: [-9999, 0] }),
			encodeCursor({ s: 'newest', d: 'p', k: [-9999, 0] }),
			encodeCursor({ s: 'newest', d: 'n', k: [4] }), // a key of the wrong length
			encodeCursor({ s: 'newest', d: 'n', k: [-2018.5, 1] }), // years and ranks are integers
			encodeCursor({ s: 'newest', d: 'n', k: [-1e300, 1] }),
			encodeCursor({ s: 'oldest', d: 'n', k: key })
		]) {
			expect(await db.searchProblems(newest, { cursor, limit: 5 }), cursor).toEqual(first);
		}
	});

	// was: keys were compared as numeric, so a page deep in a list read every row before it
	it('starts every page of a list at its place in the index', async () => {
		const sent: { text: string; parameters: unknown[] }[] = [];
		const recorder = postgres(localUrl(database, 'site'), {
			debug: (_connection, text, parameters) => void sent.push({ text, parameters })
		});
		// without the plans that suit a table of twelve rows
		const explainer = postgres(localUrl(database, 'site'), {
			max: 1,
			connection: { enable_seqscan: false, enable_bitmapscan: false, enable_sort: false }
		});
		try {
			const profile = await loadProfile(recorder);
			const connections = { sql: recorder, wordSearch: recorder };
			for (const sort of ['newest', 'oldest', 'easiest', 'hardest'] as const) {
				const first = await searchProblems(connections, profile, { sort }, { limit: 5 });
				sent.length = 0;
				await searchProblems(
					connections,
					profile,
					{ sort },
					{ cursor: first.nextCursor, limit: 5 }
				);
				const pages = sent.filter(({ text }) => text.includes('limit'));
				expect(pages, sort).toHaveLength(2);
				for (const { text, parameters } of pages) {
					const plan = await explainer.unsafe(`explain ${text}`, parameters as string[]);
					const lines = plan.map((row) => String(row['QUERY PLAN'])).join('\n');
					expect(lines, sort).toContain(`problem_cards_${sort}_idx`);
					expect(lines, sort).toMatch(/Index Cond: \(+ROW/);
					expect(lines, sort).not.toContain('Filter:');
				}
			}
		} finally {
			await Promise.all([recorder.end(), explainer.end()]);
		}
	});

	it('pages through a text search by relevance like any other order', async () => {
		const all = await db.searchProblems({ q: 'filler number' }, { limit: 50 });
		expect(all.total).toBe(7);
		const seen: string[] = [];
		let cursor: string | null = null;
		do {
			const page = await db.searchProblems({ q: 'filler number' }, { cursor, limit: 3 });
			expect(page.cursor).toBe(cursor);
			seen.push(...page.items.map((item) => item.id));
			cursor = page.nextCursor;
		} while (cursor);
		expect(seen).toEqual(all.items.map((item) => item.id));
	});

	// was: a relevance of 17 digits came back from the cursor rounded, and the page began one problem off
	it('pages through texts that answer to a query more and less, both ways', async () => {
		const data = testData();
		const fillers = data.problems.filter(({ statements: [text] }) => /filler/i.test(text.source));
		// with 53 and 142 of them the score, 1.098885 and 1.099576, has more digits when it is made as a sum
		const repeats = [0, 1, 2, 53, 142, 5, 6];
		fillers.forEach(({ statements: [text] }, index) => {
			text.source += ' Another filler of that kind.'.repeat(repeats[index]);
		});
		const varied = await backendOn(await databaseWith(data));
		const query = { q: 'filler' };
		const all = (await varied.searchProblems(query)).items.map(({ id }) => id);
		expect(all).toHaveLength(fillers.length);
		let page = await varied.searchProblems(query, { limit: 1 });
		for (const [index, id] of all.entries()) {
			expect({ start: page.start, id: page.items[0].id }).toEqual({ start: index, id });
			if (page.nextCursor) {
				page = await varied.searchProblems(query, { cursor: page.nextCursor, limit: 1 });
			}
		}
		for (const [index, id] of [...all.entries()].reverse().slice(1)) {
			page = await varied.searchProblems(query, { cursor: page.prevCursor, limit: 1 });
			expect({ start: page.start, id: page.items[0].id }).toEqual({ start: index, id });
		}
	});

	it('finds nothing, and does not fail, on text that means something to Postgres', async () => {
		for (const q of ["'", '!!!', "a:* & 'b", '<->', '\\', '"', '(', "x' | 'y"]) {
			const page = await db.searchProblems({ q });
			expect(page.total, q).toBe(page.items.length);
		}
	});

	it('ignores the stop words of a query as long as another word is left', async () => {
		const found = await db.searchProblems({ q: 'the sum of' });
		expect(found.items.map((item) => item.id)).toEqual([idOf('p1')]);
	});

	// was: a formula was a heap of its letters and numbers
	it('reads a formula as the site does', async () => {
		const texts = {
			p1: 'Let $n$ cost \\$5. Prove $$a^2 + b^2 = c^2$$ for $n \\ge 3$.',
			p3: '$\\frac{x}{y}$ and $x_1$, $10{,}000$ of $n!$, no $k$'
		};
		const data = testData();
		for (const [name, source] of Object.entries(texts)) {
			data.problems.find(({ id }) => id === idOf(name))!.statements[0].source = source;
		}
		const sql = connectLocal(await databaseWith(data));
		try {
			for (const [key, ...ways] of ONE_FORMULA) {
				const rows =
					await sql`select vodb.formula_key(way) as key from unnest(${ways}::text[]) way`;
				expect(rows.map((row) => row.key)).toEqual(ways.map(formulaKey));
				expect(ways.map(formulaKey)).toEqual(ways.map(() => key));
			}
			for (const [name, source] of Object.entries(texts)) {
				const [row] =
					await sql`select formulas from vodb.text_formulas where problem_id = ${idOf(name)}`;
				expect(row.formulas, name).toBe(formulasOf(source));
			}
		} finally {
			await sql.end();
		}
	});

	it('finds what is in the statement before what is in the choices', async () => {
		const data = testData();
		const older = data.problems.find(({ id }) => id === idOf('p1'))!;
		older.statements.push({ language: 'fr', source: 'Un zebra compte.', html: '<p>Un zebra.</p>' });
		const db = await backendOn(
			await databaseWith(data, async (sql) => {
				// options are frozen with their statement once it is current
				const [{ id }] = await sql`
					insert into vodb.statements (problem_id, language, text_kind, origin, body, status,
					                             rights_id, copy_rights_id, import_record_id)
					select problem_id, 'fr', 'translation', origin, 'Qui compte ?', 'candidate',
					       rights_id, copy_rights_id, import_record_id
					from vodb.statements where problem_id = ${idOf('f2')} returning id`;
				await sql`
					insert into vodb.statement_options (statement_id, problem_id, label, body)
					values (${id}, ${idOf('f2')}, 'A', 'Un zebra'), (${id}, ${idOf('f2')}, 'B', 'Un cheval')`;
				await sql`
					insert into vodb.statement_renders (statement_id, html, input_sha256)
					values (${id}, '<p>Qui compte ?</p>', ${FIGURE})`;
				await sql`update vodb.statements set status = 'current' where id = ${id}`;
			})
		);
		const { items } = await db.searchProblems({ q: 'zebra' });
		expect(items.map(({ id }) => id)).toEqual([idOf('p1'), idOf('f2')]);
	});

	it('does not find a longer number', async () => {
		expect((await db.searchProblems({ q: '201' })).total).toBe(0);
	});
});

/** The read model and the caches lag behind the tables; row-level security does not. */
describe('what changed since the last refresh of the read model', () => {
	let database: LocalDatabase;
	let db: PostgresBackend;
	beforeEach(async () => {
		database = await databaseWith(testData());
		db = await backendOn(database);
		await db.listSources();
		await db.getProblem('amc10-2018-a-1');
	});

	const change = async (work: (sql: Sql) => Promise<unknown>) => {
		const sql = connectLocal(database);
		try {
			await work(sql);
		} finally {
			await sql.end();
		}
	};

	// was: every list that held the problem answered 500 until the refresh
	it('leaves a withdrawn problem out', async () => {
		await change(
			(sql) => sql`update vodb.problems set status = 'withdrawn' where id = ${idOf('p1')}`
		);
		const { items } = await db.searchProblems({});
		expect(items).toHaveLength(11);
		expect(items.map((item) => item.id)).not.toContain(idOf('p1'));
		expect(await db.getProblem('amc10-2018-a-1')).toBeNull();
		expect((await db.getContest('amc10-2018-a'))!.problemCount).toBe(1);
	});

	// was: the same, and the page of the problem as well
	it('lists a problem without the text whose terms now withhold it', async () => {
		await change(
			(sql) => sql`update vodb.rights set display = 'link_only' where holder_id is not null`
		);
		const { items } = await db.searchProblems({});
		expect(items).toHaveLength(12);
		for (const item of items) {
			expect(item).toMatchObject({ displayPolicy: 'link_only', statementHtml: null });
		}
		const problem = (await db.getProblem('amc10-2018-a-1'))!;
		expect(problem.statementHtml).toBeNull();
		expect(problem.provenance.displayPolicy).toBe('link_only');
	});

	// was: the registry was kept for minutes, and a page that named a newer record answered 500
	it('credits a problem to a rights record it has not seen before', async () => {
		await change(async (sql) => {
			const [{ id }] = await sql`
				insert into vodb.rights (slug, title, display, attribution, is_certain)
				values ('new-terms', 'New terms', 'full', 'Used with permission: {title}.', false)
				returning id`;
			await sql`
				update vodb.statements set rights_id = ${id} where problem_id = ${idOf('p1')}`;
			await sql`select vodb.refresh_read_model()`;
		});
		expect((await db.getProblem('amc10-2018-a-1'))!.attribution).toBe(
			'Used with permission: 2018 AMC 10A Problem 1.'
		);
	});

	it('knows where a source is', async () => {
		const url = 'https://sets.example/test';
		await change(async (sql) => {
			await sql`update vodb.datasets set url = ${url} where title = 'Test Source'`;
			// the site keeps its list for some minutes
			const [source] = await loadSources(sql);
			expect(source).toMatchObject({ name: 'Test Source', url });
		});
		expect((await db.getProblem('amc10-2018-a-1'))!.provenance.sourceHome).toBe(url);
	});

	it('gives the whole credit on the page of a problem, and in lists what the terms demand', async () => {
		const creditVia = async (license: string) => {
			await change(async (sql) => {
				const [{ id }] = await sql`
					insert into vodb.rights (slug, title, class, display, attribution, license,
					                         governing_text, checked_on, is_certain)
					values (${`via-${license.toLowerCase()}`}, 'Terms of a transcription', 'attribute', 'full',
					        ${`Text via ${license}.`}, ${license}, 'The licence.', '2026-12-24', false)
					returning id`;
				await sql`
					update vodb.statements set via_rights_id = ${id} where problem_id = ${idOf('p1')}`;
				await sql`select vodb.refresh_read_model()`;
			});
			const { attribution, provenance } = (await db.getProblem('amc10-2018-a-1'))!;
			return [attribution, provenance.credit];
		};
		const own = 'Problem © Test Organisation.';
		expect(await creditVia('CC-BY-4.0')).toEqual([
			`${own} Text from CC-BY-4.0.`,
			`${own} Text from CC-BY-4.0; Test Source.`
		]);
		expect(await creditVia('CC0-1.0')).toEqual([own, `${own} Text from CC0-1.0; Test Source.`]);
	});
});

describe('the role of the site', () => {
	let database: LocalDatabase;
	beforeAll(async () => {
		database = await databaseWith(testData());
	});

	/** Runs a statement as the site logs in, or as a role of the public API. */
	async function as<T>(
		role: 'site' | 'anon' | 'authenticated',
		work: (sql: Sql) => Promise<T>
	): Promise<T> {
		const sql = postgres(localUrl(database, role === 'site' ? 'site' : 'administrator'), {
			max: 1
		});
		try {
			if (role !== 'site') await sql`select set_config('role', ${role}, false)`;
			return await work(sql);
		} finally {
			await sql.end();
		}
	}

	it('reads no answer key but through the reveal function, one problem at a time', async () => {
		await expect(as('site', (sql) => sql`select * from vodb_private.answers`)).rejects.toThrow(
			/permission denied for schema vodb_private/
		);
		const rows = await as(
			'site',
			(sql) => sql`select value #>> '{}' as value from vodb_site.reveal_answer(${idOf('p3')})`
		);
		expect(rows[0].value).toBe(SECRET);
	});

	it('gives the roles of the public API no way to a key', async () => {
		for (const role of ['anon', 'authenticated'] as const) {
			await expect(
				as(role, (sql) => sql`select * from vodb_private.answers`),
				role
			).rejects.toThrow(/permission denied for schema vodb_private/);
			await expect(
				as(role, (sql) => sql`select * from vodb_site.reveal_answer(${idOf('p3')})`),
				role
			).rejects.toThrow(/permission denied for schema vodb_site/);
		}
	});

	it('reveals no key of a problem that is not published', async () => {
		const rows = await as(
			'site',
			(sql) => sql`select * from vodb_site.reveal_answer(${idOf('p6')})`
		);
		expect(rows).toHaveLength(0);
	});

	it('cannot write, not even in a transaction that allows it', async () => {
		await expect(as('site', (sql) => sql`update vodb.problems set difficulty = 1`)).rejects.toThrow(
			/read-only transaction/
		);
		await expect(
			as('site', async (sql) => {
				await sql`set default_transaction_read_only = off`;
				await sql`update vodb.problems set difficulty = 1`;
			})
		).rejects.toThrow(/permission denied for table problems/);
	});

	it('is refused when it could read the keys itself', async () => {
		await expect(createPostgresBackend({ url: localUrl(database), figureStore })).rejects.toThrow(
			/may read answer keys directly\. Connect as "vodb_site"/
		);
	});
});

describe('a database that cannot serve the site', () => {
	it('is named with what it lacks', async () => {
		await expect(createPostgresBackend({ url: undefined, figureStore })).rejects.toThrow(
			/DATABASE_URL is not set/
		);
		const empty: LocalDatabase = `${inject('template')}_empty`;
		databases.push(empty);
		await createDatabase(empty, 'template0');
		await expect(
			createPostgresBackend({ url: localUrl(empty, 'site'), figureStore })
		).rejects.toThrow(/sees no vodb schema/);
	});

	it.each([['vodb_site.reveal_answer(uuid)'], ['vodb.found_problems(jsonb)']])(
		'is refused when its schema is older than the site, and has no %s',
		async (missing) => {
			const older = await databaseWith(testData(), (sql) => sql.unsafe(`drop function ${missing}`));
			await expect(
				createPostgresBackend({ url: localUrl(older, 'site'), figureStore })
			).rejects.toThrow(/older version of the schema/);
		}
	);

	// was: the site ran on such a database and left 57,000 problems out of every list
	it('is refused when its lists leave problems out', async () => {
		const older = await databaseWith(testData(), async (sql) => {
			await sql`drop index vodb.problem_cards_newest_idx`;
			await sql`
				create index problem_cards_newest_idx on vodb.problem_cards ((coalesce(-year, 0)), year_rank)
				where year_rank is not null`;
		});
		await expect(
			createPostgresBackend({ url: localUrl(older, 'site'), figureStore })
		).rejects.toThrow(/older version of the schema/);
	});

	it('is unavailable when nothing listens or the connection is lost', async () => {
		await expect(
			createPostgresBackend({ url: 'postgres://vodb_site@127.0.0.1:1/x', figureStore })
		).rejects.toThrow(BackendUnavailable);

		const database = await databaseWith(testData());
		const backend = await backendOn(database);
		expect((await backend.getStats()).problems).toBe(12);
		await dropDatabase(database);
		await expect(backend.getProblem('amc10-2018-a-1')).rejects.toThrow(BackendUnavailable);
	});

	// was: "The Database is down right now", for a search of too many texts
	it('says of a search that was ended that it took too long', async () => {
		const sql = postgres(localUrl('postgres'), { max: 1, connection: { statement_timeout: 20 } });
		await expect(reaching(async () => sql`select pg_sleep(1)`)).rejects.toThrow(SearchTooLong);
		await sql.end();
	});

	it('says which statement was imported without its HTML', async () => {
		const database = await databaseWith(
			testData(),
			(sql) => sql`delete from vodb.statement_renders`
		);
		const backend = await backendOn(database);
		await expect(backend.getProblem('amc10-2018-a-1')).rejects.toThrow(/No rendered HTML/);
	});
});
