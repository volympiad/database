/**
 * Runs the queries of the hot pages with EXPLAIN ANALYZE and prints what each one costs.
 *
 *   node scripts/explain-queries.ts [database, default site_local] [--plans]
 *
 * The queries are the ones the backend sends: it runs on a connection that records them. Exits
 * with 1 when a plan reads a large relation only to discard nearly all of it: an index is missing.
 * What needs a fair share of the rows, as the count of all problems does, is read fastest from end to
 * end, so that is only shown. So is a search in the order `known`, which has no index. What
 * `vodb.found_problems` does for a query is in no plan: there the time tells. `--plans` prints the full
 * plans. Local server only.
 */
import { parseArgs } from 'node:util';
import postgres, { type Sql } from 'postgres';
import { loadProfile } from '../src/lib/server/backends/postgres/catalogue.ts';
import { getCompetition, getContest } from '../src/lib/server/backends/postgres/papers.ts';
import { getProblem, getSource } from '../src/lib/server/backends/postgres/problem.ts';
import { searchProblems } from '../src/lib/server/backends/postgres/search.ts';
import { defaultSort } from '../src/lib/search-params.ts';
import type { PageRequest, ProblemFilters } from '../src/lib/vodb-model.ts';
import { localUrl } from './lib/local-postgres.ts';

const { values: options, positionals } = parseArgs({
	options: { plans: { type: 'boolean', default: false } },
	allowPositionals: true
});
const database = positionals[0] ?? 'site_local';

/** A sequential scan of fewer rows than this reads a table that fits in a few pages. */
const LARGE = 1000;
/** Below this share of the rows an index is the faster way to them. */
const FAIR_SHARE = 0.1;

const SEARCHES: Record<string, ProblemFilters> = {
	'no filter': {},
	newest: { sort: 'newest' },
	oldest: { sort: 'oldest' },
	hardest: { sort: 'hardest' },
	competition: { competitions: ['amc10'] },
	'competition and years': { competitions: ['amc10'], yearFrom: 2010, yearTo: 2015 },
	years: { yearFrom: 2010, yearTo: 2015 },
	'topic, easiest': { topics: ['geometry'], sort: 'easiest' },
	'narrow topic': { topics: ['geometry/circles/cyclic-quadrilaterals'] },
	'one of two topics': { topics: ['algebra', 'number-theory'] },
	'both topics': { topics: ['algebra', 'number-theory'], everyTopic: true },
	'competition and topic': { competitions: ['usamo'], topics: ['geometry'] },
	'easy problems on a topic': { topics: ['combinatorics'], difficultyMax: 3 },
	difficulty: { difficultyMin: 3, difficultyMax: 4 },
	'answer type': { answerTypes: ['integer'] },
	language: { language: 'en' },
	'one word': { q: 'triangle' },
	'common word': { q: 'number' },
	'two words, competition': { q: 'circle radius', competitions: ['amc12'] },
	'word, topic': { q: 'circle', topics: ['number-theory'] },
	title: { q: 'AMC 10 2018 A' },
	'problem by its name': { q: 'imo 1988 p6' },
	'number in any paper of a contest': { q: 'imo p6' },
	'word in the names of two hundred contests': { q: 'olympiad' },
	'two such words': { q: 'mathematical olympiad' },
	'sentence of a problem': {
		q: 'Let ABC be a triangle and let D be a point on the side BC such that AD is perpendicular to BC'
	},
	formula: { q: '(a^2+b^2)/(ab+1)' },
	'words that no problem has all': { q: 'lockers students hallway janitor' },
	'words that are close to nothing in any language': { q: 'canadian math olympiad 1990' },
	'largest contest': { competitions: ['komal'] },
	'every filter': {
		q: 'circle',
		competitions: ['amc10'],
		yearFrom: 2010,
		yearTo: 2015,
		topics: ['geometry'],
		difficultyMin: 1.5,
		difficultyMax: 4,
		answerTypes: ['multiple-choice'],
		language: 'en'
	}
};

interface PlanNode {
	'Node Type': string;
	'Relation Name'?: string;
	'Actual Rows': number;
	'Actual Loops': number;
	'Rows Removed by Filter'?: number;
	Plans?: PlanNode[];
}

const recorded: { text: string; parameters: unknown[] }[] = [];
const recorder = postgres(localUrl(database, 'site'), {
	onnotice: () => {},
	debug: (_connection, text, parameters) => void recorded.push({ text, parameters })
});
const explainer = postgres(localUrl(database, 'site'), { max: 1, onnotice: () => {} });

function* nodesOf(node: PlanNode): Generator<PlanNode> {
	yield node;
	for (const child of node.Plans ?? []) yield* nodesOf(child);
}

let wasteful = 0;

/** Runs one page, then explains every query it sent. `mayDiscard` excuses it from reading in vain. */
async function explain(
	name: string,
	page: (sql: Sql) => Promise<unknown>,
	mayDiscard = false
): Promise<void> {
	recorded.length = 0;
	const started = performance.now();
	await page(recorder);
	const wall = performance.now() - started;
	const queries = [...recorded];
	console.log(`\n${name}: ${queries.length} queries, ${wall.toFixed(0)} ms in all`);
	for (const { text, parameters } of queries) {
		const [row] = await explainer.unsafe(
			`explain (analyze, buffers, format json) ${text}`,
			parameters as string[]
		);
		const [{ Plan: plan, 'Execution Time': ms, 'Planning Time': planning }] = row['QUERY PLAN'] as {
			Plan: PlanNode;
			'Execution Time': number;
			'Planning Time': number;
		}[];
		const scans = [...nodesOf(plan)].filter((node) => {
			const read = node['Actual Rows'] + (node['Rows Removed by Filter'] ?? 0);
			return node['Node Type'] === 'Seq Scan' && read * node['Actual Loops'] >= LARGE;
		});
		const inVain = scans.filter((node) => {
			const kept = node['Actual Rows'];
			return kept < FAIR_SHARE * (kept + (node['Rows Removed by Filter'] ?? 0));
		});
		if (!mayDiscard) wasteful += inVain.length;
		const label = text.replace(/\s+/g, ' ').trim().slice(0, 70);
		console.log(
			`  ${ms.toFixed(1).padStart(7)} ms + ${planning.toFixed(1)} ms planning  ${label}` +
				scans.map((node) => `\n      SEQ SCAN ${node['Relation Name']}`).join('')
		);
		if (options.plans) console.log(JSON.stringify(plan, null, 1));
	}
}

try {
	const profile = await loadProfile(recorder);
	const search = (sql: Sql, filters: ProblemFilters, page?: PageRequest) =>
		searchProblems({ sql, wordSearch: sql }, profile, filters, page);
	for (const [name, filters] of Object.entries(SEARCHES)) {
		const first = await search(recorder, filters);
		const mayDiscard = (filters.sort ?? defaultSort(filters)) === 'known';
		await explain(`search, ${name} (${first.total})`, (sql) => search(sql, filters), mayDiscard);
		if (first.nextCursor) {
			await explain(
				`search, ${name}, second page`,
				(sql) => search(sql, filters, { cursor: first.nextCursor }),
				mayDiscard
			);
		}
	}
	await explain('problem page', (sql) => getProblem(sql, 'amc10-2018-a-8'));
	await explain('text to copy', (sql) => getSource(sql, 'amc10-2018-a-8', 'en'));
	await explain('paper', (sql) => getContest(sql, 'amc10-2018-a'));
	await explain('competition', (sql) => getCompetition(sql, 'amc10'));
} finally {
	await Promise.all([recorder.end(), explainer.end()]);
}
if (wasteful > 0) {
	console.error(`\n${wasteful} sequential scans discard nearly all of ${LARGE} rows or more`);
	process.exitCode = 1;
}
