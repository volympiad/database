/** The school year in the name of a paper. Pure. */

/** "1998/99" or "2015/2016", as "2015/2016 Round 1" begins with it. */
const SEASON = /^\d{4}\/\d{2,4}(?= |$)/;

export const seasonOf = (paper: string | null): string | null => paper?.match(SEASON)?.[0] ?? null;

/** What tells a paper from the others of its season or year, "Round 1"; `null` when there is nothing. */
export const withoutSeason = (paper: string | null): string | null =>
	paper?.replace(SEASON, '').trim() || null;
