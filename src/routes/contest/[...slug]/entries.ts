/** What a paper says about its problems taken together. Pure. */
import { bareNumber } from '#lib/labels.ts';
import {
	SITE_LANGUAGE,
	type ContestDetail,
	type ContestEntry,
	type LanguageCode
} from '#lib/vodb-model.ts';

/**
 * The problems in the order of their numbers, and those without one. The numbers that only the source gives are
 * taken where they complete ours, a "5" between 4 and 6. Where two problems share a number, or one lies beyond
 * the end of the paper, the source counts something else, a round or all years together, and none is taken.
 */
export function inOrder({ entries, fullCount }: Pick<ContestDetail, 'entries' | 'fullCount'>): {
	numbered: ContestEntry[];
	unnumbered: ContestEntry[];
} {
	const known = entries.filter(({ label }) => label !== null);
	const others = entries.filter(({ label }) => label === null);
	const given = others.flatMap((entry) => {
		const label = bareNumber(entry.problem.appearance);
		return label === null ? [] : { ...entry, label };
	});
	const all = [...known, ...given];
	const last = fullCount ?? Math.max(all.length, ...known.map(({ label }) => Number(label)));
	const numbers = new Set(all.map(({ label }) => Number(label)));
	// "B2" and "11.4" are no numbers one could count on from
	const completes =
		numbers.size === all.length &&
		[...numbers].every((number) => Number.isInteger(number) && number <= last);
	if (given.length === 0 || !completes) return { numbered: known, unnumbered: others };
	return {
		numbered: all.sort((a, b) => Number(a.label) - Number(b.label)),
		unnumbered: others.filter(({ problem }) => bareNumber(problem.appearance) === null)
	};
}

/** Whether it makes a mock: one that lacks more than a problem in five would be another contest. */
export const canBeMock = ({
	isPaper,
	problemCount,
	fullCount
}: Pick<ContestDetail, 'isPaper' | 'problemCount' | 'fullCount'>): boolean =>
	isPaper && (fullCount === null || 5 * (fullCount - problemCount) <= fullCount);

/**
 * The numbers that the source gives to problems we have no number for, by id, where no other problem
 * of the paper has the same: a paper filed without its parts has several first problems.
 */
export function soleNumbers(entries: ContestEntry[]): Map<string, string> {
	const marked = entries.flatMap(({ label, problem }) => {
		const number = label ?? bareNumber(problem.appearance);
		return number === null ? [] : { id: problem.id, number, isKnown: label !== null };
	});
	const sharing = Map.groupBy(marked, ({ number }) => number);
	return new Map(
		marked
			.filter(({ number, isKnown }) => !isKnown && sharing.get(number)!.length === 1)
			.map(({ id, number }) => [id, number])
	);
}

/**
 * The languages that most of the paper can be read in besides the one it is shown in. One of them is
 * asked for with `ask`; the language of the site is what there is to see when none is.
 */
export function otherLanguages(
	entries: ContestEntry[]
): { language: LanguageCode; ask: LanguageCode | undefined }[] {
	const isMost = (count: number) => count > entries.length / 2;
	const texts = Map.groupBy(
		entries.flatMap(({ problem }) => problem.languages),
		(language) => language
	);
	const isShown = (language: LanguageCode) =>
		isMost(entries.filter(({ problem }) => problem.statementLanguage === language).length);
	return [...texts]
		.filter(([language, of]) => isMost(of.length) && !isShown(language))
		.map(([language]) => ({ language, ask: language === SITE_LANGUAGE ? undefined : language }));
}

/**
 * The credit that most often stands with a text, to be given once for all and not with each. `null` where no
 * two have the same, or a text has none: it would seem to have this one.
 */
export function sharedCredit(credits: (string | null)[]): string | null {
	const groups = [...Map.groupBy(credits, (credit) => credit)];
	const [most] = groups.sort(([, a], [, b]) => b.length - a.length);
	return most && most[1].length > 1 && !credits.includes(null) ? most[0] : null;
}
