import { describe, expect, it } from 'vitest';
import { tellsSubject } from './telling-label.ts';

describe('tellsSubject', () => {
	it.each([
		['IMO Shortlist 2019', 'C5'],
		['IMO Shortlist 1995', 'S2'],
		['Balkan MO Shortlist 2007', 'N2'],
		['RMM Shortlist 2017', 'G1'],
		['Bulgarian Olympiad Week 2015', 'NT1']
	])('sees the subject in the letter: %s %s', (paper, label) => {
		expect(tellsSubject(paper, label)).toBe(true);
	});

	it.each([
		['Putnam 2019', 'A1'],
		['Dutch MO 2019 First round', 'C1'],
		['German Kangaroo 1998 Grades 11–13', 'C10'],
		['KöMaL 2026', 'C.1911'],
		['Mathematical Reflections 2026', 'S750'],
		['BAMO 2026 BAMO-8', 'C']
	])('leaves a letter that is a part of the paper or a series: %s %s', (paper, label) => {
		expect(tellsSubject(paper, label)).toBe(false);
	});

	it.each([
		['IMO Shortlist 1989', '23'],
		['IMO 2019', '3'],
		['IMO Shortlist 2011', null]
	])('has nothing to say of a number, or of none: %s %s', (paper, label) => {
		expect(tellsSubject(paper, label)).toBe(false);
	});
});
