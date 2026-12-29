/** How difficult a query asks for, on the scale of 1 to 10: "easy", "very hard", "difficulty 5". Pure. */
import { DIFFICULTY_MAX, DIFFICULTY_MIN, type SortKey } from '../../vodb-model.ts';

/** Difficulty in words, on its scale of 1 to 10. */
export interface Bounds {
	min?: number;
	max?: number;
}

/** What a phrase of difficulty asks for: a range, and an order where a range would say little. */
export interface DifficultyPhrase {
	bounds: Bounds | null;
	sort: SortKey | null;
	/** Whether it is of difficulty whatever stands beside it. "Easy" is, only beside a name or alone. */
	isPlain: boolean;
	/** How many words it has. */
	length: number;
}

const EASY = { bounds: { max: 3 }, sort: 'easiest' } as const;
const VERY_EASY = { bounds: { max: 2 }, sort: 'easiest' } as const;
const MEDIUM = { bounds: { min: 3, max: 6 }, sort: null } as const;
const HARD = { bounds: { min: 6 }, sort: 'hardest' } as const;
const VERY_HARD = { bounds: { min: 8 }, sort: 'hardest' } as const;
const PHRASES = new Map<string, Pick<DifficultyPhrase, 'bounds' | 'sort'>>([
	['easy', EASY],
	['very easy', VERY_EASY],
	['beginner', VERY_EASY],
	['beginners', VERY_EASY],
	['elementary', VERY_EASY],
	['medium', MEDIUM],
	['intermediate', MEDIUM],
	['hard', HARD],
	['difficult', HARD],
	['challenging', HARD],
	['very hard', VERY_HARD],
	['very difficult', VERY_HARD],
	['easiest', { bounds: null, sort: 'easiest' }],
	['hardest', { bounds: null, sort: 'hardest' }]
]);

/** "Difficulty around 7", "difficulty from 3 to 5". */
const BEFORE_A_LEVEL = new Set(['about', 'around', 'of', 'from', 'between']);

/** "5" is about 5: hardly a problem is rated with a whole number. */
const ABOUT = 0.5;

const level = (word: string | undefined): number | null => {
	if (word === undefined || !/^\d+(?:\.\d+)?$/.test(word)) return null;
	const value = Number(word);
	return value >= DIFFICULTY_MIN && value <= DIFFICULTY_MAX ? value : null;
};

/** The phrase that begins at this word, if one does. */
export function difficultyAt(words: string[], from: number): DifficultyPhrase | null {
	const [first, ...others] = words.slice(from, from + 5);
	const skipped = first === 'difficulty' && BEFORE_A_LEVEL.has(others[0]) ? 1 : 0;
	const [second, third, fourth] = others.slice(skipped);
	if (first === 'difficulty') {
		const low = level(second);
		if (low === null) return null;
		const isTo = third === 'to' || third === 'and';
		const high = level(isTo ? fourth : third);
		const bounds =
			high === null
				? { min: Math.max(low - ABOUT, DIFFICULTY_MIN), max: Math.min(low + ABOUT, DIFFICULTY_MAX) }
				: { min: Math.min(low, high), max: Math.max(low, high) };
		return {
			bounds,
			sort: null,
			isPlain: true,
			length: skipped + (high === null ? 2 : isTo ? 4 : 3)
		};
	}
	const very = PHRASES.get(`${first} ${second}`);
	if (very) return { ...very, isPlain: false, length: 2 };
	const word = PHRASES.get(first);
	return word ? { ...word, isPlain: false, length: 1 } : null;
}
