/**
 * What the kinds of answers are called is the same at every site. The names live in rudis, and this copies
 * them here unchanged. Never edit the copy.
 *
 *   node scripts/sync-shared.ts           copy
 *   node scripts/sync-shared.ts --check   fail when the copy differs (part of `npm run verify`)
 *
 * The check passes with a note where rudis is not checked out beside this repository, and fails when the copy
 * is missing.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const source = resolve(root, '../rudis/src/catalogue/answer-types.ts');
const target = resolve(root, 'src/lib/catalogue/answer-types.ts');

function fail(message: string): never {
	console.error(message);
	process.exit(1);
}

if (!process.argv.includes('--check')) {
	if (!existsSync(source)) fail(`${source} does not exist`);
	mkdirSync(dirname(target), { recursive: true });
	writeFileSync(target, readFileSync(source));
	console.log(`copied from ${source}`);
} else if (!existsSync(target)) {
	fail(`${target} is missing. Run "npm run shared:sync".`);
} else if (!existsSync(source)) {
	console.log(`${source} is not here; not compared`);
} else if (!readFileSync(source).equals(readFileSync(target))) {
	fail(`${target} is not a copy of ${source}. Run "npm run shared:sync".`);
} else {
	console.log(`identical to ${source}`);
}
