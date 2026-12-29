import { describe, expect, it } from 'vitest';
import {
	creditLine,
	creditOf,
	licencesOf,
	listCreditOf,
	paperOf,
	type Chain,
	type Citation,
	type Place,
	type Terms
} from './credit.ts';
import type { Source } from './registry.ts';

const citation: Citation = {
	title: '2018 AMC 10A Problem 8',
	collection: 'AMC 10',
	edition: '2018',
	part: 'A',
	label: '8',
	year: 2018
};

describe('creditLine', () => {
	it('fills every placeholder the schema defines', () => {
		expect(creditLine('{title}. © {year} MAA.', citation)).toBe(
			'2018 AMC 10A Problem 8. © 2018 MAA.'
		);
		expect(creditLine('{edition} {collection} {part}, Problem #{label}, (c) MAA', citation)).toBe(
			'2018 AMC 10 A, Problem #8, (c) MAA'
		);
	});

	it('drops an empty or unknown placeholder with the space before it', () => {
		const undated = { ...citation, year: null, part: '' };
		expect(creditLine('© {year} HMMT, {collection} {part}.', undated)).toBe('© HMMT, AMC 10.');
		expect(creditLine('Problem {number}.', citation)).toBe('Problem.');
		expect(creditLine('Problem {constructor}.', citation)).toBe('Problem.');
	});
});

describe('the rights records of a text', () => {
	const terms = (changes: Partial<Terms>): Terms => ({
		holder: null,
		attribution: null,
		license: null,
		licenseUrl: null,
		asksForCredit: false,
		...changes
	});
	const holder = terms({ holder: 'MAA', attribution: '© {year} MAA.' });
	const open = terms({
		attribution: 'From the archive.',
		license: 'CC0-1.0',
		licenseUrl: 'https://licence.example/cc0'
	});
	const none: Chain<Terms> = { holder: null, intermediary: null, copy: null };
	/** On the page of a problem whose only place is `place`, in a paper under the terms of `of`. */
	const at = (place: Citation, of: Terms, source: Source | null = null) => {
		const shown: Place = { citation: place, rights: { ...none, holder: of } };
		return { shown, places: [shown], source };
	};
	const untold = at(citation, holder);

	it('credits every hand once, from the holder down', () => {
		expect(creditOf({ holder, intermediary: open, copy: open }, untold)).toBe(
			'© 2018 MAA. From the archive.'
		);
	});

	it('has no credit where no record has a line', () => {
		expect(creditOf({ ...none, holder: terms({}) }, untold)).toBeNull();
		expect(creditOf(none, untold)).toBeNull();
	});

	it('names the source of the text, by its own line where it has one', () => {
		const source = {
			name: 'Some Set (2024): the texts',
			url: 'https://sets.example/x/its-owner/set'
		};
		const of = (copy: Terms) => creditOf({ ...none, holder, copy }, at(citation, holder, source));
		expect(of(terms({}))).toBe('© 2018 MAA. Text from Some Set.');
		expect(of(open)).toBe('© 2018 MAA. From the archive.');
		// was: "dataset its-owner/set, CC BY 4.0"
		expect(of(terms({ attribution: 'Text via its-owner/set (2024), CC BY 4.0.' }))).toBe(
			'© 2018 MAA. Text from Some Set (2024), CC BY 4.0.'
		);
		expect(of(terms({ attribution: 'Its Club; dataset its-owner/set.' }))).toBe(
			'© 2018 MAA. Its Club; Some Set.'
		);
	});

	// was: "Data via ..." and "Index data: ..." under every problem of a list
	it('credits in a list the holder, and others only where their terms demand it', () => {
		const copyOf = (license: string | null, asksForCredit = true) =>
			terms({ attribution: 'Text via X.', license, asksForCredit });
		const inList = (copy: Terms) => listCreditOf({ ...none, holder, copy }, untold);
		for (const license of ['CC-BY-4.0', 'CC-BY-SA-4.0', 'CC-BY-NC-4.0', null]) {
			expect(inList(copyOf(license)), `${license}`).toBe('© 2018 MAA. Text from X.');
		}
		for (const license of ['CC0-1.0', 'MIT', 'Apache-2.0']) {
			expect(inList(copyOf(license)), license).toBe('© 2018 MAA.');
		}
		expect(inList(copyOf(null, false))).toBe('© 2018 MAA.');
		expect(listCreditOf({ ...none, copy: copyOf('MIT') }, untold)).toBeNull();
	});

	const lineOf = (attribution: string, place = citation) => {
		const own = terms({ attribution });
		return creditOf({ ...none, holder: own }, at(place, own));
	};

	it('leaves out the title, which stands above the text', () => {
		expect(lineOf('{title}. © {year} MAA.')).toBe('© 2018 MAA.');
		expect(lineOf('{title}.')).toBeNull();
		expect(lineOf('Used with permission: {title}.')).toBe(
			'Used with permission: 2018 AMC 10A Problem 8.'
		);
	});

	// was: "© 1990 HMMT" on the page of 1990 AIME Problem 15, whose text is that of HMMT 2009
	describe('of a problem set in several contests', () => {
		const aime: Place = {
			citation: { ...citation, title: '1990 AIME Problem 15', year: 1990 },
			rights: { ...none, holder }
		};
		const hmmtTerms = terms({ holder: 'HMMT', attribution: '{title}. © {year} HMMT.' });
		const hmmt: Place = {
			citation: { ...citation, title: 'HMMT February 2009 Algebra Problem 8', year: 2009 },
			rights: { ...none, holder: hmmtTerms }
		};
		const again: Place = {
			citation: { ...citation, title: 'HMMT February 2012 Guts Problem 3', year: 2012 },
			rights: hmmt.rights
		};
		const places = [aime, hmmt, again];
		const credited = (text: Terms, shown: Place) =>
			creditOf({ ...none, holder: text }, { shown, places, source: null });

		// was: a problem of the IMO credited to Kosovo, where it was set again, and to nobody else
		it('begins with the contest in the title, and then has holder, year and name of the one the text is from', () => {
			const line = '© 1990 MAA. Text as in HMMT February 2009 Algebra Problem 8. © 2009 HMMT.';
			expect(credited(hmmtTerms, aime)).toBe(line);
			expect(
				listCreditOf({ ...none, holder: hmmtTerms }, { shown: aime, places, source: null })
			).toBe(line);
			const bare = terms({ holder: 'HMMT', attribution: '© {year} HMMT.' });
			expect(credited(bare, aime)).toBe('© 1990 MAA. © 2009 HMMT.');
		});

		it('says no more than that where the contest in the title asks for nothing', () => {
			const silent: Place = { ...aime, rights: { ...none, holder: terms({ holder: 'MAA' }) } };
			expect(credited(hmmtTerms, silent)).toBe(
				'HMMT February 2009 Algebra Problem 8. © 2009 HMMT.'
			);
		});

		it('takes the paper on the page where that is one of the holder', () => {
			expect(credited(hmmtTerms, hmmt)).toBe('© 2009 HMMT.');
			expect(credited(hmmtTerms, again)).toBe('© 2012 HMMT.');
			expect(credited(holder, aime)).toBe('© 1990 MAA.');
		});

		it('knows a contest by its holder where a year has terms of its own', () => {
			const ofOneYear = terms({ ...holder });
			expect(credited(ofOneYear, aime)).toBe('© 1990 MAA.');
			// two records without a holder have nothing in common
			const unknown = terms({ attribution: '© {year} somebody.' });
			const nameless: Place = { ...aime, rights: { ...none, holder: terms({}) } };
			expect(
				creditOf(
					{ ...none, holder: unknown },
					{ shown: nameless, places: [nameless], source: null }
				)
			).toBe('© somebody.');
		});

		it('gives no year where the contest of the holder is none of its places', () => {
			const elsewhere = terms({ holder: 'CEMC', attribution: '{title}. © {year} CEMC.' });
			expect(credited(elsewhere, aime)).toBe('© CEMC.');
		});
	});

	it('names a data set without the path to it', () => {
		const line = 'Data: Some Set (its-owner/some_set.v2) (2024).';
		expect(lineOf(line)).toBe('Data: Some Set (2024).');
	});

	// was: "Transcription: AoPS community. Index data: olymmath (tamnd/olymmath), CC0 1.0."
	it('says in one sentence where the text comes from', () => {
		const via = (attribution: string) => terms({ attribution });
		const chain = {
			holder,
			intermediary: via('Transcription: AoPS community.'),
			copy: via('Index data: olymmath (tamnd/olymmath), CC0 1.0.')
		};
		expect(creditOf(chain, untold)).toBe(
			'© 2018 MAA. Text from the AoPS community; olymmath, CC0 1.0.'
		);
		expect(lineOf('Text via MathNet (MIT), CC BY 4.0.')).toBe(
			'Text from MathNet (MIT), CC BY 4.0.'
		);
		expect(creditOf({ ...chain, copy: via('Labels: Arquimedes, CC BY 4.0.') }, untold)).toBe(
			'© 2018 MAA. Text from the AoPS community. Topics from Arquimedes, CC BY 4.0.'
		);
		// was: not a word of where the text is from
		const direct = { holder, intermediary: null, copy: via('Labels: Arquimedes, CC BY 4.0.') };
		expect(creditOf(direct, untold)).toBe(
			'© 2018 MAA. Text and topics from Arquimedes, CC BY 4.0.'
		);
	});

	// was: the notice of a book of 1985-2000 under the Putnam problems of every year
	it('gives a notice for some years with the problems of those years', () => {
		const notice = '{title}. © MAA. 1985-2000: first published in a book, (c)2002 by the MAA.';
		const of = (year: number | null) => lineOf(notice, { ...citation, year });
		for (const year of [1985, 2000]) {
			expect(of(year)).toBe('© MAA. First published in a book, (c)2002 by the MAA.');
		}
		for (const year of [1984, 2001]) expect(of(year)).toBe('© MAA.');
		expect(of(null)).toContain('1985-2000: first published');
	});

	// was: only the licence of the holder was read, and that of the data set was never shown
	it('gives the licence of each hand, a record once', () => {
		const licence = { name: 'CC0-1.0', url: 'https://licence.example/cc0' };
		expect(licencesOf({ ...none, holder, copy: open })).toEqual([{ layer: 'copy', ...licence }]);
		expect(licencesOf({ holder: open, intermediary: null, copy: open })).toEqual([
			{ layer: 'holder', ...licence }
		]);
		expect(licencesOf({ ...none, holder })).toEqual([]);
	});
});

it('leaves of a paper what its contest and year do not say', () => {
	expect(paperOf('2018', 'A', 2018)).toBe('A');
	expect(paperOf('2021 Fall', 'A', 2021)).toBe('Fall A');
	expect(paperOf('2020', null, 2020)).toBeNull();
	expect(paperOf('Round 1', null, null)).toBe('Round 1');
	// a season that begins with the year is not the year
	expect(paperOf('2018/19', 'Final', 2018)).toBe('2018/19 Final');
	expect(paperOf('2018/19', null, 2019)).toBe('2018/19');
	expect(paperOf('20th', null, 2009)).toBe('20th');
});
