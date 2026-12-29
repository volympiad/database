/**
 * Builds the fixture the site runs on until the real database exists.
 *
 *   node scripts/build-fixture.ts [legacy-dir] [out-dir] [--if-stale]
 *
 * Reads the read-only export of the old production tables (default ../data/raw/legacy) and writes
 *   {out}/vodb.json            flat tables in the shape of src/lib/server/backends/fixture-format.ts
 *   {out}/assets/{id}.svg      the diagrams, copied from the ones ../vodb-admin/figures rendered
 *
 * What it does to the legacy rows:
 *  - AoPS wiki HTML is reduced to a small allowlist of tags; every `<img class="latex" alt="$..$">`
 *    becomes KaTeX markup rendered here, so the site never loads an image from another host
 *  - diagrams become `<figure data-asset="ID"></figure>` placeholders
 *  - AMC 10 / AMC 12 problems with identical statements in the same sitting become ONE problem
 *    with two appearances
 *  - rows with no usable statement become `link_only` and their text is not stored: empty rows,
 *    wiki navigation boxes, rows that only point at another paper, rows that print their own
 *    answer (a solution filed as the statement), rows with a formula KaTeX cannot render
 *  - vandalised "problem 26" rows are dropped
 *
 * With `--if-stale` nothing is rebuilt when {out}/vodb.json was written by this very version of
 * the builder; a missing fixture, or one from other conversion code, is built.
 *
 * Nothing is fetched from the network.
 */
import { createHash } from 'node:crypto';
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { FixtureAsset, FixtureData } from '../src/lib/server/backends/fixture-format.ts';
import { FIXTURE_VERSION } from '../src/lib/server/backends/fixture-format.ts';
import { assembleFixture } from './lib/assemble.ts';
import {
	legacyCollection,
	legacyOrganisation,
	legacyProblem,
	legacySource,
	parseJsonl
} from './lib/legacy.ts';
import { svgSize } from './lib/svg-size.ts';

// strict: an unknown option is an error, not a rebuild that ignores it
const { values: options, positionals: args } = parseArgs({
	options: { 'if-stale': { type: 'boolean', default: false } },
	allowPositionals: true
});
const legacyDir = resolve(args[0] ?? process.env.VODB_LEGACY_DIR ?? '../data/raw/legacy');
const outDir = resolve(args[1] ?? process.env.VODB_FIXTURE_DIR ?? '.fixture');

const figuresDir = resolve(process.env.VODB_FIGURES_DIR ?? '../data/figures/legacy');

/**
 * Identifies the code that shapes the fixture: this script, the file format, every module under
 * `lib/` (specs excluded) and the KaTeX release. A fixture carrying another value was built by
 * different code and is stale. The modules are found, not listed, so a new one counts without
 * anyone having to add it here.
 */
function builderId(): string {
	const modules = readdirSync(join(import.meta.dirname, 'lib'), {
		recursive: true,
		encoding: 'utf8'
	})
		.filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
		.map((file) => join('lib', file));
	const files = [
		'build-fixture.ts',
		'../src/lib/server/backends/fixture-format.ts',
		...modules
	].sort();
	const hash = createHash('sha256');
	for (const file of files) {
		// the name too: moving code between modules is a change of the builder
		hash.update(`${file}\n`);
		hash.update(readFileSync(join(import.meta.dirname, file)));
	}
	hash.update(createRequire(import.meta.url)('katex/package.json').version);
	return hash.digest('hex').slice(0, 16);
}
const builder = builderId();

if (options['if-stale'] && existsSync(join(outDir, 'vodb.json'))) {
	let existing: Partial<FixtureData> = {};
	try {
		existing = JSON.parse(readFileSync(join(outDir, 'vodb.json'), 'utf8')) as Partial<FixtureData>;
	} catch {
		// unreadable: rebuild
	}
	if (existing.version === FIXTURE_VERSION && existing.meta?.builder === builder) {
		console.log(`fixture in ${outDir} is up to date (builder ${builder})`);
		process.exit(0);
	}
	console.log(`fixture in ${outDir} was built by other conversion code: rebuilding`);
}
if (!existsSync(join(legacyDir, 'vodb_problems_new.jsonl'))) {
	console.error(
		`No legacy export in ${legacyDir}. Pass its directory: node scripts/build-fixture.ts <legacy-dir>`
	);
	process.exit(1);
}

/** The rows of one table of the export, each checked against the shape the builder relies on. */
function readTable<T>(name: string, guard: (value: unknown) => T): T[] {
	const file = join(legacyDir, name);
	return parseJsonl(readFileSync(file, 'utf8'), file, guard);
}

const { fixture, assetSources, report } = assembleFixture(
	{
		organisations: readTable('vodb_organizations.jsonl', legacyOrganisation),
		collections: readTable('vodb_collections.jsonl', legacyCollection),
		sources: readTable('vodb_sources.jsonl', legacySource),
		problems: readTable('vodb_problems_new.jsonl', legacyProblem)
	},
	{ builtAt: new Date().toISOString(), builder }
);

// Last line of defence: nothing that is displayed may carry KaTeX's error markup.
const unrendered = fixture.problems.filter((problem) =>
	problem.statements.some((statement) => /katex-error|color:#cc0000/.test(statement.html))
);
if (unrendered.length > 0) {
	console.error(
		`${unrendered.length} displayed statements contain a formula KaTeX did not render: ` +
			unrendered.map((problem) => problem.id).join(', ')
	);
	process.exit(1);
}

/**
 * Copies the rendered diagrams, which are filed under the SHA-256 of their Asymptote code, and measures them.
 * An image without code was never hosted by the legacy site either, so it always shows a placeholder.
 */
function copyFigures(sources: typeof assetSources) {
	const assetsDir = join(outDir, 'assets');
	rmSync(assetsDir, { recursive: true, force: true });
	mkdirSync(assetsDir, { recursive: true });
	const missing: string[] = [];
	const sizes = new Map<string, FixtureAsset['size']>();
	for (const [id, { kind, source }] of Object.entries(sources)) {
		if (kind !== 'asymptote') continue;
		const rendered = join(figuresDir, `${createHash('sha256').update(source).digest('hex')}.svg`);
		if (existsSync(rendered)) {
			copyFileSync(rendered, join(assetsDir, `${id}.svg`));
			sizes.set(id, svgSize(readFileSync(rendered, 'utf8')));
		} else {
			missing.push(id);
		}
	}
	return { sizes, missing };
}

mkdirSync(outDir, { recursive: true });
const figures = copyFigures(assetSources);
const assets = fixture.assets.map((asset) => ({ ...asset, size: figures.sizes.get(asset.id) }));
writeFileSync(join(outDir, 'vodb.json'), JSON.stringify({ ...fixture, assets }));

console.log(`fixture written to ${outDir}`);
console.table(fixture.meta.counts);
console.log(
	`${figures.sizes.size} diagrams copied from ${figuresDir}; ` +
		`${figures.missing.length} are not there and show a placeholder: ${figures.missing.join(', ') || 'none'}`
);
for (const [defect, slugs] of Object.entries(report.defects)) {
	if (slugs.length > 0) console.log(`link-only, ${defect}: ${slugs.join(', ')}`);
}
if (report.katexErrorSamples.length > 0) {
	console.log(
		`KaTeX could not render ${report.katexErrors} formulas; first ${report.katexErrorSamples.length}:`
	);
	for (const sample of report.katexErrorSamples) console.log('  ', JSON.stringify(sample));
}
