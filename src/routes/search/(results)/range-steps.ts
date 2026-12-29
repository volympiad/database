/** Ranges for whoever does not think in numbers: how hard the problems of an AIME are. */
import { DIFFICULTY_MAX, DIFFICULTY_MIN } from '#lib/vodb-model.ts';

export interface RangeStep {
	label: string;
	/** Without one of them it is open at that end. */
	from?: number;
	to?: number;
}

/** They overlap, as the contests do. */
export const DIFFICULTY_STEPS: readonly Required<RangeStep>[] = [
	{ label: 'AMC 8', from: DIFFICULTY_MIN, to: 2 },
	{ label: 'AMC 10 and 12', from: 2, to: 4.5 },
	{ label: 'AIME', from: 3, to: 7 },
	{ label: 'National olympiads', from: 5, to: 8 },
	{ label: 'IMO', from: 6, to: DIFFICULTY_MAX }
];

export const YEAR_STEPS: readonly RangeStep[] = [
	{ label: '2020 and later', from: 2020 },
	{ label: '2010s', from: 2010, to: 2019 },
	{ label: '2000s', from: 2000, to: 2009 },
	{ label: '1990s', from: 1990, to: 1999 },
	{ label: 'Before 1990', to: 1989 }
];
