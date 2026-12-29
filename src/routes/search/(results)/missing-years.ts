/** Searches for a year that a contest does not have: what to say instead of "No problems found". Pure. */
import { rangeLabel } from '#lib/active-filters.ts';
import type { Facets, ProblemFilters } from '#lib/vodb-model.ts';

export interface MissingYears {
	/** "No IMO problems from 1980". */
	title: string;
	/** The contests asked for, which say what years there are. */
	contests: { name: string; href: string }[];
}

/** For a search that finds nothing and asks for contests and years alone, else `null`. */
export function missingYears(
	filters: ProblemFilters,
	facets: Pick<Facets, 'competitions'>
): MissingYears | null {
	const { competitions = [], yearFrom, yearTo, sort: _, ...others } = filters;
	const isMore = Object.values(others).some((value) => value !== undefined);
	if (isMore || (yearFrom === undefined && yearTo === undefined)) return null;
	const asked = facets.competitions.filter(({ slug }) => competitions.includes(slug));
	if (asked.length === 0) return null;
	const years = rangeLabel(yearFrom, yearTo);
	return {
		title: `No ${asked.map(({ shortName }) => shortName).join(' or ')} problems ${/^\d/.test(years) ? 'from ' : ''}${years}`,
		contests: asked.map(({ slug, shortName }) => ({
			name: `${shortName}: all years`,
			href: `/competition/${slug}`
		}))
	};
}
