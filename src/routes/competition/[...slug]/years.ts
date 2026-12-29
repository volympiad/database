/** The years of a contest as its page lists them. Pure. */
import { editionName, sharedSeason } from '#lib/labels.ts';
import type { CompetitionDetail, ContestSummary } from '#lib/vodb-model.ts';

export interface Year {
	year: number | null;
	/** "2019", or the season, "2025/26"; empty when neither is known. */
	title: string;
	/** The paper that the year alone tells from all others, as most are where a year has one. */
	own: ContestSummary | null;
	/** The others, each with what tells it from its neighbors: "I" and "II", "Final Grade 9". */
	papers: { contest: ContestSummary; name: string }[];
	/** What is known to be of that year and of none of its papers. */
	others: ContestSummary[];
}

/** The papers of a year without the year in their names; `name` is empty where that was all of it. */
function readYear({ year, contests }: CompetitionDetail['editions'][number]) {
	const papers = contests.filter(({ isPaper }) => isPaper);
	const season =
		papers.length === 1 ? editionName(papers[0]) : sharedSeason(papers.map(({ paper }) => paper));
	const title = season ?? String(year ?? '');
	const nameOf = (paper: string) =>
		paper.startsWith(title) ? paper.slice(title.length).trim() : paper;
	return {
		year,
		title,
		papers: papers.map((contest) => ({ contest, name: nameOf(contest.paper ?? '') })),
		others: contests.filter(({ isPaper }) => !isPaper)
	};
}

export function yearsOf({ editions }: Pick<CompetitionDetail, 'editions'>): Year[] {
	const years = editions.map(readYear);
	// "Second round", where no year has another paper alone, is no news in any of them
	const alone = new Set(years.flatMap(({ papers }) => (papers.length === 1 ? papers[0].name : [])));
	return years.map(({ title, papers, ...rest }) => {
		const isPlain = ({ name }: (typeof papers)[number]) =>
			name === '' || (papers.length === 1 && alone.size === 1);
		const own = (title && papers.find(isPlain)?.contest) || null;
		return {
			...rest,
			title,
			own,
			papers: papers
				.filter(({ contest }) => contest !== own)
				.map(({ contest, name }) => ({ contest, name: name || contest.name }))
		};
	});
}

/** Papers whose names begin alike: "Final stage Grade" and "8", "9", "10", "11". */
export interface PaperGroup {
	/** What the names have in common; empty for a paper that stands for itself. */
	label: string;
	papers: Year['papers'];
}

/** Of fewer papers each is as quickly read with its whole name. */
const SMALLEST_GROUP = 4;

/** The papers of a year in their order, put together so that the fewest words are said twice. */
export function groupsOf(papers: Year['papers']): PaperGroup[] {
	const words = papers.map(({ name }) => name.split(' '));
	/** With how many words all names from `start` to before `end` begin. None is used up by them. */
	const sharedWords = (start: number, end: number): number => {
		let count = 0;
		const isShared = (name: string[]) =>
			name.length > count + 1 && name[count] === words[start][count];
		while (words.slice(start, end).every(isShared)) count++;
		return count;
	};

	// From the last paper to the first: how many words the best grouping from there on saves, and where its first group ends.
	const saved = new Array<number>(papers.length + 1).fill(0);
	const ends = papers.map((_, index) => index + 1);
	for (let start = papers.length - 1; start >= 0; start--) {
		saved[start] = saved[start + 1];
		for (let end = start + SMALLEST_GROUP; end <= papers.length; end++) {
			const saving = (end - start - 1) * sharedWords(start, end) + saved[end];
			if (saving > saved[start]) {
				saved[start] = saving;
				ends[start] = end;
			}
		}
	}

	const groups: PaperGroup[] = [];
	for (let start = 0; start < papers.length; start = ends[start]) {
		const count = ends[start] - start > 1 ? sharedWords(start, ends[start]) : 0;
		groups.push({
			label: words[start].slice(0, count).join(' '),
			papers: papers.slice(start, ends[start]).map(({ contest }, index) => ({
				contest,
				name: words[start + index].slice(count).join(' ')
			}))
		});
	}
	return groups;
}

/** In letters: what a cell has room for on a phone, in one word, in one name and in all of a year. */
const LONGEST_WORD = 6;
const LONGEST_NAME = 12;
const LONGEST_YEAR = 24;
/** Fewer years are a short list, in which nobody has to look for one. */
const MANY_YEARS = 10;

/** Whether every year fits into a cell of a grid. A line of its own is for years of many papers, or of long names. */
export const isCompact = (years: Year[]): boolean =>
	years.every(({ year, papers }) => {
		const names = papers.map(({ name }) => name);
		const longest = (texts: string[]) => Math.max(0, ...texts.map(({ length }) => length));
		return (
			year !== null &&
			names.join('').length <= LONGEST_YEAR &&
			longest(names) <= LONGEST_NAME &&
			longest(names.flatMap((name) => name.split(/[\s-]/))) <= LONGEST_WORD
		);
	});

/** Two halves of a decade: a narrow screen has them below each other. */
export type Decade = [(Year | null)[], (Year | null)[]];

/**
 * The years as a calendar, the newest decade first: one looks for a year by its last digit, and sees which are
 * missing. `null` for a contest of few years, which are listed as they come.
 */
export function decadesOf(years: Year[]): Decade[] | null {
	if (years.length < MANY_YEARS) return null;
	const byYear = new Map(years.map((year) => [year.year!, year]));
	const all = [...byYear.keys()];
	const first = Math.floor(Math.min(...all) / 10);
	const last = Math.floor(Math.max(...all) / 10);
	const half = (from: number) =>
		Array.from({ length: 5 }, (_, index) => byYear.get(from + index) ?? null);
	return Array.from({ length: last - first + 1 }, (_, index): Decade => {
		const decade = (last - index) * 10;
		return [half(decade), half(decade + 5)];
	});
}
