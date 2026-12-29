import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { ProblemSummary } from '../../vodb-model.ts';
import { describeVodbBackend } from './contract.ts';
import type { FixtureData } from './fixture-format.ts';
import { createFixtureBackend, loadFixtureBackend } from './fixture.ts';
import { idOf, testData } from './fixture.testdata.ts';
import { decodeCursor, encodeCursor } from './keyset.ts';

describe('the fixture backend keeps the contract', () => {
	describeVodbBackend(async (data) => createFixtureBackend(data));
});

// What follows is true of this backend only: how it encodes a cursor, where its figures live.
const db = createFixtureBackend(testData());
const ids = (items: ProblemSummary[]) => items.map((item) => item.id);

describe('cursors of the fixture backend', () => {
	it('hands out opaque cursors that carry a key, not an offset', async () => {
		const page = await db.searchProblems({ sort: 'newest' }, { limit: 5 });
		expect(page.nextCursor).toMatch(/^[A-Za-z0-9_-]+$/);
		expect(decodeCursor(page.nextCursor)).toEqual({ s: 'newest', d: 'n', k: [4] });
	});

	// was: a made-up cursor gave "12 problems" above an empty list
	it('answers a well-formed cursor that leads to no page with the first page', async () => {
		const newest = { sort: 'newest' } as const;
		const first = await db.searchProblems(newest, { limit: 5 });
		expect(first.cursor).toBeNull();
		const unusable = [
			// past the end of the list
			encodeCursor({ s: 'newest', d: 'n', k: [999_999] }),
			// made for another sort order
			encodeCursor({ s: 'oldest', d: 'n', k: [4] }),
			// before the first row
			encodeCursor({ s: 'newest', d: 'n', k: [-1] }),
			encodeCursor({ s: 'newest', d: 'p', k: [0] }),
			encodeCursor({ s: 'newest', d: 'p', k: [3] })
		];
		for (const cursor of unusable) {
			const page = await db.searchProblems(newest, { cursor, limit: 5 });
			expect(ids(page.items), cursor).toEqual(ids(first.items));
			expect(page.total, cursor).toBe(12);
			expect(page.cursor, cursor).toBeNull();
			expect(page.prevCursor, cursor).toBeNull();
		}
	});

	it('settles a made-up cursor on the canonical one in a single step', async () => {
		// a key between two rows: page 2 of "hardest" reached through a key that no row has
		const hardest = await db.searchProblems({ sort: 'hardest' }, { limit: 3 });
		const key = decodeCursor(hardest.nextCursor)!.k;
		const between = encodeCursor({ s: 'hardest', d: 'n', k: [key[0], key[1], key[2] + 0.5] });
		const page = await db.searchProblems({ sort: 'hardest' }, { cursor: between, limit: 3 });
		expect(page.cursor).toBe(hardest.nextCursor);
		const again = await db.searchProblems({ sort: 'hardest' }, { cursor: page.cursor, limit: 3 });
		expect(again.cursor).toBe(page.cursor);
		expect(ids(again.items)).toEqual(ids(page.items));
	});
});

describe('figures of the fixture backend', () => {
	it('resolve figures to image URLs', async () => {
		const [first] = (await db.searchProblems({ q: '\\sin' })).items;
		expect(first.statementHtml).toBe(
			'<p>A triangle.</p><figure class="vo-figure" data-kind="asymptote">' +
				'<img src="/assets/aaaaaaaaaaaaaaaa.svg" alt="Diagram" width="120" height="80" ' +
				'loading="lazy" decoding="async"></figure>'
		);
	});

	it('serves a placeholder for a figure that has not been rendered, and gives the page its size', async () => {
		const data = testData();
		delete data.assets[0].size;
		const undrawn = createFixtureBackend(data);
		const asset = (await undrawn.readAsset('aaaaaaaaaaaaaaaa.svg'))!;
		expect(asset.contentType).toBe('image/svg+xml');
		const svg = new TextDecoder().decode(asset.body);
		expect(svg).toContain('Diagram not rendered yet');
		const { statementHtml } = (await undrawn.getProblem('amc12-2018-a-1'))!;
		const size = /width="\d+" height="\d+"/;
		expect(size.exec(statementHtml!)?.[0]).toBe(size.exec(svg)?.[0]);
	});
});

describe('the answers of the fixture backend', () => {
	it('shows no text for a problem whose policy is full and that has none on file', async () => {
		const data = testData();
		data.problems[1].statements = [{ language: 'en', source: '', html: '' }];
		const changed = createFixtureBackend(data);
		expect(await changed.getProblem('amc12-2018-a-1')).toMatchObject({
			displayPolicy: 'full',
			statementHtml: null
		});
	});

	it('names the backend that answered', async () => {
		expect((await db.getStats()).backend).toBe('fixture');
	});
});

describe('createFixtureBackend', () => {
	it('refuses a fixture written for another version', () => {
		expect(() => createFixtureBackend({ ...testData(), version: 0 })).toThrow(/npm run fixture/);
	});

	it('refuses a reference to a row that is not there, naming both ends', () => {
		const broken: [change: (data: FixtureData) => void, message: RegExp][] = [
			[
				(data) => (data.competitions[0].organisationId = 'o-x'),
				/competition "c-10" .* organisation "o-x"/
			],
			// a competition without papers is checked as well
			[
				(data) => (data.competitions[3].organisationId = 'o-x'),
				/competition "c-empty" .* organisation "o-x"/
			],
			[
				(data) => (data.contests[0].competitionId = 'c-x'),
				/contest "t-10-18a" .* competition "c-x"/
			],
			[
				(data) => (data.appearances[0].contestId = 't-x'),
				/appearance of problem "0{8}-.* contest "t-x"/
			],
			[
				(data) => (data.appearances[0].problemId = 'p-x'),
				/appearance of problem "p-x" .* problem "p-x"/
			],
			[
				(data) => (data.appearances[0].competitionId = 'c-x'),
				/appearance of problem "0{8}-.* competition "c-x"/
			],
			[(data) => (data.aliases['OLD-1'] = 'p-x'), /alias "OLD-1" .* problem "p-x"/],
			[(data) => (data.problems[0].topics = ['knots']), /problem "0{8}-.* topic "knots"/],
			[
				(data) => (data.topics[4].parent = 'shapes'),
				/topic "geometry\/trigonometry" .* topic "shapes"/
			]
		];
		for (const [change, message] of broken) {
			const data = testData();
			change(data);
			expect(() => createFixtureBackend(data), String(message)).toThrow(message);
		}
	});

	it('refuses a place that contradicts itself', () => {
		const elsewhere = testData();
		elsewhere.appearances[0].competitionId = 'c-12';
		expect(() => createFixtureBackend(elsewhere)).toThrow(/filed under competition "c-12"/);
		const nowhere = testData();
		nowhere.appearances[0].contestId = null;
		expect(() => createFixtureBackend(nowhere)).toThrow(/has a number and no contest/);
	});

	it('refuses a key that occurs twice instead of letting one row hide the other', () => {
		const broken: [change: (data: FixtureData) => void, message: RegExp][] = [
			// two problems numbered 1 in one paper
			[(data) => (data.appearances[1].label = '1'), /two appearances "amc10-2018-a-1"/],
			[
				(data) => (data.contests[1].slug = 'amc10-2018-a'),
				/two contests with the slug "amc10-2018-a"/
			],
			[(data) => (data.contests[1].id = 't-10-18a'), /two contests with the id "t-10-18a"/],
			[(data) => (data.competitions[1].slug = 'amc10'), /two competitions with the slug "amc10"/],
			[(data) => (data.problems[1].id = idOf('p1')), /two problems with the id "0{8}-/],
			[(data) => data.assets.push(data.assets[0]), /two assets with the id "aaaaaaaaaaaaaaaa"/]
		];
		for (const [change, message] of broken) {
			const data = testData();
			change(data);
			expect(() => createFixtureBackend(data), String(message)).toThrow(message);
		}
	});

	it('refuses a served problem without a statement', () => {
		const data = testData();
		data.problems[0].statements = [];
		expect(() => createFixtureBackend(data)).toThrow(/problem "0{8}-.*" has no statement/);
	});

	it('accepts references to a hidden problem: they lead nowhere', async () => {
		// p6 is hidden, and the test data gives it an appearance and an alias
		expect(await db.getProblem('imo-2020-2')).toBeNull();
		expect(await db.getProblem('OLDIMO-2')).toBeNull();
	});
});

describe('a legacy slug', () => {
	it('does not take over the address of a paper it reads like', async () => {
		const data = testData();
		data.aliases['AMC10-2018-A-2'] = idOf('p2');
		const problem = (await createFixtureBackend(data).getProblem('amc10-2018-a-2'))!;
		expect(problem.appearance.slug).toBe('amc10-2018-a-2');
		expect(problem.slug).toBe('amc12-2018-a-1');
	});
});

describe('loadFixtureBackend', () => {
	const dir = mkdtempSync(join(tmpdir(), 'vodb-fixture-spec-'));
	afterAll(() => rmSync(dir, { recursive: true, force: true }));

	/** A directory holding `vodb.json` with the given content. */
	function fixtureDir(name: string, content: string): string {
		mkdirSync(join(dir, name));
		writeFileSync(join(dir, name, 'vodb.json'), content);
		return join(dir, name);
	}

	it('loads a fixture directory', async () => {
		const backend = await loadFixtureBackend(fixtureDir('good', JSON.stringify(testData())));
		expect((await backend.getStats()).problems).toBe(12);
		// no assets directory: every figure is a placeholder
		expect(await backend.readAsset('aaaaaaaaaaaaaaaa.svg')).not.toBeNull();
	});

	it('says "no fixture", and how to get one, only when the file is not there', async () => {
		const missing = join(dir, 'nowhere');
		await expect(loadFixtureBackend(missing)).rejects.toThrow(
			`No fixture at ${join(missing, 'vodb.json')}. Build it with "npm run fixture"`
		);
		// a file that is there but cannot be read as one is another failure, with its own cause
		mkdirSync(join(dir, 'unreadable', 'vodb.json'), { recursive: true });
		await expect(loadFixtureBackend(join(dir, 'unreadable'))).rejects.toThrow(
			`Cannot read the fixture at ${join(dir, 'unreadable', 'vodb.json')}: EISDIR`
		);
	});

	it('names the file when its content is not a usable fixture', async () => {
		const cases: [name: string, content: string, message: string][] = [
			['truncated', '{"version": 2, "meta"', 'is not JSON: '],
			['null', 'null', 'is not a fixture: it has no version'],
			['list', '[]', 'is not a fixture: it has no version'],
			[
				'old',
				JSON.stringify({ ...testData(), version: 1 }),
				'cannot be used: Fixture is version 1'
			],
			[
				'inconsistent',
				JSON.stringify({ ...testData(), organisations: [] }),
				'cannot be used: Fixture is inconsistent: '
			]
		];
		for (const [name, content, message] of cases) {
			const at = fixtureDir(name, content);
			await expect(loadFixtureBackend(at), name).rejects.toThrow(
				`The fixture at ${join(at, 'vodb.json')} ${message}`
			);
		}
	});
});
