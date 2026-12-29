/** How long the contestants of a paper have, in words. Pure. Judge copies this file, so it imports types only. */
import type { ContestDetail, TimeGiven } from './vodb-model.ts';

/** The time of a paper sat at once, or that of each of its days. */
export type Sittings = Pick<ContestDetail, 'time' | 'days'>;

/** "75 min", "4 h 30 min": minutes alone below two hours, as contests say it. */
export function lengthText(minutes: number): string {
	const [hours, rest] = minutes < 120 ? [0, minutes] : [Math.floor(minutes / 60), minutes % 60];
	return [hours > 0 && `${hours} h`, rest > 0 && `${rest} min`].filter(Boolean).join(' ');
}

const list = new Intl.ListFormat('en-US');

const usually = (times: TimeGiven[]): string =>
	times.every(({ isOfficial }) => isOfficial) ? '' : 'usually ';

/** Whether the time of the whole paper is known: its own, or that of every one of its days. Judge asks. */
export const isTimed = ({ time, days }: Sittings): boolean =>
	time !== null || (days.length > 0 && days.every((day) => day.time !== null));

/**
 * The time of a paper: "75 min", "usually 3 h", "2 days, 4 h 30 min each", "2 sessions, 3 h each",
 * "2 days, 4 h and 4 h 30 min". `null` when nothing is known of it.
 */
export function timeText({ time, days }: Sittings): string | null {
	if (time) return usually([time]) + lengthText(time.minutes);
	const timed = days.flatMap(({ name, time }) => (time ? [{ name, time }] : []));
	if (timed.length === 0) return null;
	// of a day that stands alone, and where that of another is not known, it is said which one it is
	if (timed.length === 1 || timed.length < days.length) {
		return timed
			.map(({ name, time }) => `${name}: ${usually([time])}${lengthText(time.minutes)}`)
			.join(', ');
	}
	const times = timed.map(({ time }) => time);
	const lengths = times.map(({ minutes }) => lengthText(minutes));
	const noun = days.every(({ name }) => name.startsWith('Session')) ? 'sessions' : 'days';
	const isSame = new Set(lengths).size === 1;
	return (
		`${days.length} ${noun}, ` +
		usually(times) +
		(isSame ? `${lengths[0]} each` : list.format(lengths))
	);
}
