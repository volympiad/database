/** Whether words were meant as the name of a contest that the library does not have. Pure. */
import { isYear, nameWords } from '../../name-words.ts';

/** What contests are called beside a country. "Tournament" and "cup" are missing: they are in the texts of problems. */
const CONTEST_WORDS: ReadonlySet<string> = new Set([
	...['mo', 'tst', 'olympiad', 'olympiads', 'olympiade', 'olympiades'],
	...['olimpiada', 'olimpiadas', 'olimpiade', 'concours', 'concurso'],
	...['competition', 'contest', 'championship']
]);
/** Such an end needs no year to be the end of a name. */
const END_OF_NAME =
	/ (?:mo|tst|math(?:s|ematics|ematical)? (?:olympiad|competition|contest|championship))$/;
/** In words, with a year and the number of a problem. A longer query is a piece of a problem. */
const LONGEST_NAME = 7;

/**
 * "Japan MO 2010", "Canadian Mathematical Olympiad". To be asked where no problem has all of the words: the closest have
 * the year and an "olympiad" in common with the name, and say nothing of what is lacking.
 */
export function seemsContest(query: string): boolean {
	const words = nameWords(query);
	if (words.length > LONGEST_NAME) return false;
	return (
		END_OF_NAME.test(words.join(' ')) ||
		(words.some((word) => CONTEST_WORDS.has(word)) && words.some(isYear))
	);
}
