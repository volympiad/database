/**
 * Writes the words of the English statements to `src/lib/server/backends/statement-words.ts`, for the spelling of
 * queries. To be run after a large import, against a database that holds the whole library:
 *
 *   node scripts/statement-words.ts vodb_night
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isNear } from '../src/lib/server/backends/spelling.ts';
import { withLocal } from './lib/local-postgres.ts';

/** In how many problems a word has to be. */
const LEAST = 20;
/** A word is a slip of the pen where one that differs by a letter is in this many times as many problems. */
const SLIP = 20;

const FORMULA = String.raw`\$[^$]*\$`;
/** No TeX command, and no part of a longer word. */
const WORD = String.raw`(?<![\\[:alpha:]])([a-zA-Z]{5,})(?![[:alpha:]])`;

const [database] = process.argv.slice(2);
if (!database) throw new Error('Name the database: node scripts/statement-words.ts DATABASE');

const counted = await withLocal(
	database,
	(sql) => sql<{ word: string; problems: number }[]>`
		select word, count(*)::integer as problems
		from (select distinct t.problem_id, lower(said[1]) as word
		      from vodb.problem_texts t
		      join vodb.statements s on s.id = t.statement_id
		      cross join lateral regexp_matches(
		        regexp_replace(s.body, ${FORMULA}, ' ', 'g'), ${WORD}, 'g') said
		      where t.language = 'en' and t.is_displayable) words
		group by word having count(*) >= ${LEAST}
		order by problems desc, word`
);

const words = counted
	.filter(
		({ word, problems }) =>
			!counted.some(
				(other) =>
					other.problems >= SLIP * problems &&
					isNear(word, other.word) &&
					!word.startsWith(other.word) &&
					!other.word.startsWith(word)
			)
	)
	.map(({ word }) => word);

const lines = words.join(' ').match(/.{1,96}(?: |$)/g) ?? [];
const file = resolve(import.meta.dirname, '../src/lib/server/backends/statement-words.ts');
writeFileSync(
	file,
	`/**
 * The words of five letters and more that are in the English texts of ${LEAST} problems or more, the most common
 * first. Written by \`scripts/statement-words.ts\`.
 */
export const STATEMENT_WORDS: readonly string[] = \`
${lines.map((line) => `\t${line.trim()}`).join('\n')}
\`
	.trim()
	.split(/\\s+/);
`
);
console.log(`${words.length} words, ${counted.length - words.length} slips left out: ${file}`);
