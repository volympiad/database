import { describe, expect, it } from 'vitest';
import { isTimed, lengthText, timeText } from './times.ts';
import type { ContestDetail } from './vodb-model.ts';

const official = (minutes: number) => ({ minutes, isOfficial: true });
const usual = (minutes: number) => ({ minutes, isOfficial: false });

/** A paper of days with these times, by the names "Day 1", "Day 2" and so on. */
const daysOf = (
	...times: (ContestDetail['time'] | null)[]
): Pick<ContestDetail, 'time' | 'days'> => ({
	time: null,
	days: times.map((time, index) => ({ name: `Day ${index + 1}`, time }))
});

describe('lengthText', () => {
	it.each([
		[60, '60 min'],
		[75, '75 min'],
		[119, '119 min'],
		[120, '2 h'],
		[180, '3 h'],
		[200, '3 h 20 min'],
		[270, '4 h 30 min']
	])('says %i minutes as "%s"', (minutes, words) => {
		expect(lengthText(minutes)).toBe(words);
	});
});

describe('timeText', () => {
	it('gives the time of a paper sat at once', () => {
		expect(timeText({ time: official(75), days: [] })).toBe('75 min');
		expect(timeText({ time: usual(180), days: [] })).toBe('usually 3 h');
	});

	it('gives the time of each day of an olympiad', () => {
		expect(timeText(daysOf(official(270), official(270)))).toBe('2 days, 4 h 30 min each');
		expect(timeText(daysOf(usual(270), usual(270)))).toBe('2 days, usually 4 h 30 min each');
		expect(timeText(daysOf(official(240), official(270)))).toBe('2 days, 4 h and 4 h 30 min');
		expect(timeText(daysOf(official(270), official(270), official(240)))).toBe(
			'3 days, 4 h 30 min, 4 h 30 min, and 4 h'
		);
		expect(timeText(daysOf(official(45), official(120)))).toBe('2 days, 45 min and 2 h');
	});

	it('calls the sessions of one day sessions', () => {
		const days = ['Session A', 'Session B'].map((name) => ({ name, time: official(180) }));
		expect(timeText({ time: null, days })).toBe('2 sessions, 3 h each');
	});

	it('names the day where another is missing or has no time', () => {
		expect(timeText({ time: null, days: [{ name: 'Day 2', time: official(270) }] })).toBe(
			'Day 2: 4 h 30 min'
		);
		expect(timeText(daysOf(official(270), null))).toBe('Day 1: 4 h 30 min');
	});

	it('says nothing where nothing is known', () => {
		expect(timeText({ time: null, days: [] })).toBeNull();
		expect(timeText(daysOf(null, null))).toBeNull();
	});
});

it('knows the time of a paper only with that of every day', () => {
	expect(isTimed({ time: official(75), days: [] })).toBe(true);
	expect(isTimed(daysOf(official(270), official(240)))).toBe(true);
	expect(isTimed(daysOf(official(270), null))).toBe(false);
	expect(isTimed({ time: null, days: [] })).toBe(false);
});
