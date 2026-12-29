/**
 * What both backends agree on about names and order. Pure: rows in, rows out.
 */
import { nameWords } from '../../name-words.ts';
import { withoutSeason } from '../../season.ts';
import type {
	CompetitionGroup,
	Contest,
	ContestDetail,
	ContestRef,
	ContestSummary,
	ProblemFilters
} from '../../vodb-model.ts';

/** Order of names and paper labels: case ignored, digits as numbers ("AMC 8" before "AMC 10"). */
export const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/**
 * A slug as lookups key it: they forgive case and stray slashes. A NUL (`%00` in an address) is
 * dropped: no name holds one, and Postgres refuses a text that does, even in a comparison.
 */
export const normaliseSlug = (slug: string) =>
	slug
		.replaceAll('\0', '')
		.trim()
		.replace(/^\/+|\/+$/g, '')
		.toLowerCase();

/** Two letters are a mark, as in "P 4"; a longer word says something. */
const isTelling = (word: string) => /^\p{L}{3}/u.test(word);

/**
 * Whether the mark of a source names one problem of the place to a reader: "Match 1 Right Triangles
 * 5-3" does. It has to end in a number, or it is that of a group of problems; to have a word, or the
 * number would pass for that of the paper; to be in our letters; and to say no word of the place's
 * name again, as "13th Cabri Clubs 2 p9" does.
 */
function namesProblem(mark: string, place: string): boolean {
	const known = new Set(nameWords(place));
	const words = nameWords(mark).filter(isTelling);
	return (
		/\d\p{L}?\.?$/u.test(mark) &&
		words.some((word) => !word.startsWith('problem')) &&
		words.every((word) => /^\p{Script=Latin}+$/u.test(word) && !known.has(word))
	);
}

/**
 * Title of a problem whose number is not known: the name of the deepest place that is, its paper or
 * its competition, and the mark of the source where that names the problem.
 */
export const titleFrom = (place: string, mark: string | null) =>
	mark !== null && namesProblem(mark, place) ? `${place}, ${mark}` : place;

/** Whether a paper of this year is one the filters ask for. A year that is not known is in no range. */
export const inYears = (
	year: number | null,
	{ yearFrom, yearTo }: Pick<ProblemFilters, 'yearFrom' | 'yearTo'>
): boolean =>
	(yearFrom === undefined || (year !== null && year >= yearFrom)) &&
	(yearTo === undefined || (year !== null && year <= yearTo));

/** What tells whether a contest is a paper. */
export interface HeldContest extends Pick<Contest, 'year' | 'paper'> {
	/** Whether the number of any of its problems is known. */
	hasNumbers: boolean;
}

/**
 * Tells the papers of a competition from what is filed under a year alone, or under a sitting that had
 * several papers: "2021 Fall AMC 10" beside "Fall A" and "Fall B". An edition without a number on any
 * problem is a paper only when its year has no other one, and its name does not begin that of another.
 */
export function tellPapers<T extends HeldContest>(
	contests: T[]
): (Omit<T, 'hasNumbers'> & Pick<ContestSummary, 'isPaper'>)[] {
	const isUnplaced = ({ paper, hasNumbers }: HeldContest) =>
		!hasNumbers && withoutSeason(paper) === null;
	const ofYear = Map.groupBy(contests, ({ year }) => year);
	const isPaper = (contest: T): boolean => {
		const others = ofYear.get(contest.year)!.filter((other) => other !== contest);
		if (isUnplaced(contest)) return others.every(isUnplaced);
		const { paper, hasNumbers } = contest;
		return hasNumbers || !others.some((other) => other.paper?.startsWith(`${paper} `));
	};
	return contests.map((contest) => {
		const { hasNumbers: _, ...summary } = contest;
		return { ...summary, isPaper: isPaper(contest) };
	});
}

/**
 * The last year whose problems may lead a list of the newest; those of a later one end it. A season
 * goes by the year it ends in, so its papers can be dated ahead: within the contests a reader has
 * chosen they are the latest all the same, and there `null` sets no bound.
 */
export const newestYear = ({
	competitions
}: Pick<ProblemFilters, 'competitions'>): number | null =>
	competitions?.length ? null : new Date().getUTCFullYear();

/** Undated editions come first in time and last in "newest first" lists. */
const UNDATED = 0;

/** The contests of one competition in sitting order; in a year, what is no paper comes last. */
export function chronological<T extends Pick<ContestSummary, 'year' | 'paper' | 'isPaper'>>(
	contests: T[]
): T[] {
	return [...contests].sort(
		(a, b) =>
			(a.year ?? UNDATED) - (b.year ?? UNDATED) ||
			Number(b.isPaper) - Number(a.isPaper) ||
			collator.compare(a.paper ?? '', b.paper ?? '')
	);
}

/** The papers of one competition by edition, newest first. */
export function editionsOf(
	contests: ContestSummary[]
): { year: number | null; contests: ContestSummary[] }[] {
	const byYear = new Map<number | null, ContestSummary[]>();
	for (const contest of chronological(contests)) {
		const edition = byYear.get(contest.year);
		if (edition) edition.push(contest);
		else byYear.set(contest.year, [contest]);
	}
	return [...byYear].map(([year, papers]) => ({ year, contests: papers })).reverse();
}

const refTo = ({ slug, name, year, paper }: ContestSummary): ContestRef => ({
	slug,
	name,
	year,
	paper
});
const linkTo = (contest: ContestSummary | undefined) => (contest ? refTo(contest) : null);

/** The papers sat before and after the one with this slug; none of what is no paper. */
export function neighbours(
	contests: ContestSummary[],
	slug: string
): Pick<ContestDetail, 'previous' | 'next'> {
	const papers = chronological(contests.filter(({ isPaper }) => isPaper));
	const at = papers.findIndex((paper) => paper.slug === slug);
	if (at === -1) return { previous: null, next: null };
	return { previous: linkTo(papers[at - 1]), next: linkTo(papers[at + 1]) };
}

/** The other papers of its year, "AIME II" beside "AIME I"; none where the year is not known. */
export function sameYear(contests: ContestSummary[], slug: string): ContestRef[] {
	const year = contests.find((contest) => contest.slug === slug)?.year ?? null;
	if (year === null) return [];
	return chronological(contests)
		.filter((contest) => contest.isPaper && contest.year === year && contest.slug !== slug)
		.map(refTo);
}

/** The paper of the same name in the nearest years before and after. */
export function yearsAround(
	contests: ContestSummary[],
	slug: string
): Pick<ContestDetail, 'yearBefore' | 'yearAfter'> {
	const paper = contests.find((contest) => contest.slug === slug);
	const name = withoutSeason(paper?.paper ?? null);
	const same = chronological(contests).filter(
		(contest) => contest.isPaper && withoutSeason(contest.paper) === name
	);
	const at = paper?.isPaper ? paper.year : null;
	if (at === null) return { yearBefore: null, yearAfter: null };
	return {
		yearBefore: linkTo(same.findLast(({ year }) => year !== null && year < at)),
		yearAfter: linkTo(same.find(({ year }) => year !== null && year > at))
	};
}

/** Groups by the name of the organisation, the ones without one last; competitions by name. */
export function sortGroups(groups: CompetitionGroup[]): CompetitionGroup[] {
	return groups
		.map((group) => ({
			...group,
			competitions: [...group.competitions].sort((a, b) =>
				collator.compare(a.shortName, b.shortName)
			)
		}))
		.sort(
			(a, b) =>
				Number(a.organisation === null) - Number(b.organisation === null) ||
				collator.compare(a.organisation?.name ?? '', b.organisation?.name ?? '') ||
				(a.country ?? '').localeCompare(b.country ?? '')
		);
}
