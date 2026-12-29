import { describe, expect, it } from 'vitest';
import { searchHref } from '../../search-params.ts';
import type { Offer, ProblemFilters } from '../../vodb-model.ts';
import { createDirectory } from './directory.ts';
import { COMPETITIONS, PAPERS, TOPICS } from './names.testdata.ts';
import type { NamedPaper } from './paper-names.ts';

/** In March 2021 "Spring" is all that a source says; the papers of the fall are known, and "Fall" is what is left. */
const LEFT = { slug: 'amc10-2021-fall', competition: 'amc10', year: 2021, names: ['2021 Fall'] };
const FALL = ['A', 'B'].map((paper) => ({
	slug: `amc10-2021-fall-${paper.toLowerCase()}`,
	competition: 'amc10',
	year: 2021,
	names: [`2021 Fall ${paper}`]
}));

const YEAR_FIRST = ['ajhsme', 'amc8', 'amc10', 'amc12', 'aime'];
/** The titles the library gives a paper and its edition: "2021 Fall AMC 10A", "IMO 2020". */
function titlesOf({ competition, names: [name] }: NamedPaper) {
	const contest = COMPETITIONS.find(({ slug }) => slug === competition)!.names[1].name;
	const [, year, part = ''] = /^(\d{4}(?: Fall)?) ?(.*)$/.exec(name)!;
	if (!YEAR_FIRST.includes(competition)) {
		return { title: `${contest} ${name}`.trim(), editionTitle: `${contest} ${year}` };
	}
	const editionTitle = `${year} ${contest}`;
	return {
		title: `${editionTitle}${part.length === 1 && part !== 'I' ? '' : ' '}${part}`.trim(),
		editionTitle
	};
}
const directory = createDirectory({
	competitions: COMPETITIONS.map((entry) => ({
		...entry,
		shortName: entry.names[1].name,
		name: entry.names[2]?.name ?? entry.names[1].name,
		partNames: entry.slug === 'gbr-bmo' ? ['BMO Round 1'] : [],
		problemCount: 100
	})),
	papers: [...PAPERS, LEFT, ...FALL].map((paper) => ({
		...paper,
		...titlesOf(paper),
		isPaper: paper !== LEFT,
		problemCount: 15,
		fullCount: null
	})),
	topics: TOPICS,
	mathematics: TOPICS.map(({ name }) => name)
});

describe('offers', () => {
	/** As a reader sees them, for the search a query becomes. */
	const offersFor = (q: string, chosen: ProblemFilters = {}) => directory.offers({ ...chosen, q });
	const sayOffer = (offer: Offer): string => {
		if ('search' in offer) return offer.name;
		const count = 'paperCount' in offer ? `${offer.paperCount} papers` : offer.problemCount;
		return `${offer.name}, ${count}`;
	};
	const offered = (q: string, chosen?: ProblemFilters) =>
		offersFor(q, chosen)
			.filter((offer) => !('search' in offer))
			.map(sayOffer);
	const namesakes = (q: string, chosen?: ProblemFilters) =>
		offersFor(q, chosen).flatMap((offer) =>
			offer.kind === 'namesake' ? [[offer.name, searchHref({ filters: offer.search })]] : []
		);
	const words = (q: string, chosen?: ProblemFilters) =>
		offersFor(q, chosen).flatMap((offer) =>
			offer.kind === 'words' ? [[offer.name, searchHref({ filters: offer.search })]] : []
		);

	it('are the papers of a contest and a year', () => {
		expect(offered('AIME 2020')).toEqual(['2020 AIME I, 15', '2020 AIME II, 15']);
		expect(offered('imo 1988')).toEqual(['IMO 1988, 15']);
		expect(offered('aime 2020 geometry')).toEqual(['2020 AIME I, 15', '2020 AIME II, 15']);
	});

	it('are the paper that is named, also with the number of a problem', () => {
		expect(offered('AIME 2020 II')).toEqual(['2020 AIME II, 15']);
		expect(offered('imo 1988 p6')).toEqual(['IMO 1988, 15']);
		expect(offered('amc 10a 2015 geometry')).toEqual(['2015 AMC 10A, 15']);
		// "a 12" is no problem of the other paper
		expect(offered('amc 10 2015 a 12')).toEqual(['2015 AMC 10A, 15']);
		expect(offered('aime 2020 5')).toEqual(['2020 AIME I, 15', '2020 AIME II, 15']);
	});

	it('are the contest, for a contest without a year', () => {
		expect(offered('aime')).toEqual(['AIME, 6 papers']);
		// nothing of it is filed under a paper
		expect(offered('tournament of towns')).toEqual([]);
		// years of several papers are what the results are for
		expect(offered('aime 2019-2020')).toEqual([]);
	});

	it('are the topic of a word that is looked for in the texts', () => {
		expect(offered('circle')).toEqual([expect.stringMatching(/^Circles, /)]);
		expect(offered('circle', { competitions: ['usamo'] })).toHaveLength(1);
		expect(offered('circles')).toEqual([]); // it is a filter already
		expect(offered('ordered pairs')).toEqual([]);
	});

	it('stay in the contests that were chosen', () => {
		expect(offered('2015 a', { competitions: ['amc12'] })).toEqual([]);
		expect(offered('circle', { competitions: ['aime'] })).toHaveLength(1);
	});

	// was: nothing, below the filter that was left from the search before
	it('are the paper that is named, whatever contest was chosen before', () => {
		expect(offered('AIME 2020 I', { competitions: ['usamo'] })).toEqual(['2020 AIME I, 15']);
	});

	// was: three problems offered as "2021 Fall AMC 10", and neither of the two papers
	it('are the papers of a sitting and not what is left of it', () => {
		expect(offered('amc 10 2021 fall')).toEqual(['2021 Fall AMC 10A, 15', '2021 Fall AMC 10B, 15']);
		expect(offered('amc 10 2021 fall b')).toEqual(['2021 Fall AMC 10B, 15']);
	});

	it('are the places the query names to the end, before those whose name goes on', () => {
		// the shortlist of the IMO of that year is near, and not what was asked for
		expect(offered('imo 2015 p1')).toEqual(['IMO 2015, 15']);
	});

	it('are no contest for a word of mathematics in its name', () => {
		const { offers } = createDirectory({
			topics: TOPICS,
			mathematics: ['Circles'],
			competitions: [
				{
					slug: 'bmc',
					shortName: 'Berkeley Math Circle',
					name: 'Berkeley Math Circle',
					names: [{ name: 'Berkeley Math Circle', yearFrom: null, yearTo: null }],
					partNames: [],
					problemCount: 5
				}
			],
			papers: [
				{
					slug: 'bmc-2021',
					competition: 'bmc',
					year: 2021,
					names: ['2021'],
					title: 'Berkeley Math Circle 2021',
					editionTitle: 'Berkeley Math Circle 2021',
					isPaper: true,
					problemCount: 5,
					fullCount: null
				}
			]
		});
		expect(offers({ q: 'circle' }).map(({ kind }) => kind)).toEqual(['topic']);
		expect(offers({ q: 'berkeley circle' }).map(({ kind }) => kind)).toEqual(['competition']);
	});

	// was: "HMMT" was the one in February, and the way to the one in November was not to be seen
	it('name the other contests that the name may have meant', () => {
		expect(namesakes('hmmt')).toEqual([['HMMT November', '/search?q=HMMT+November']]);
		// by the name of its first round
		expect(namesakes('bmo')).toEqual([['British MO', '/search?q=British+MO']]);
		expect(namesakes('bmo 2015')).toEqual([]);
		expect(namesakes('imo geometry')).toEqual([
			['IMO Shortlist', '/search?q=IMO+Shortlist+Geometry']
		]);
		// only with papers of that year, and in the place of the contest alone
		expect(namesakes('imo 2010')).toEqual([['IMO Shortlist 2010', '/search?q=IMO+Shortlist+2010']]);
		expect(namesakes('imo 2020')).toEqual([]);
		expect(namesakes('imo', { topics: ['algebra'] })[0][1]).toBe(
			'/search?q=IMO+Shortlist&topic=algebra'
		);
		for (const query of ['hmmt february', 'aime', 'putnam', 'triangle', 'imo 1988 p6']) {
			expect(namesakes(query), query).toEqual([]);
		}
	});

	// was: "2015" found the problems with this number in their text, and not one of the year
	it('lead to the number, for whoever did not mean the year', () => {
		const text = '“2015” in the text of a problem';
		expect(words('2015')).toEqual([[text, '/search?q=%222015%22']]);
		expect(words('problems from 2015', { topics: ['geometry'] })).toEqual([
			[text, '/search?q=%222015%22&topic=geometry']
		]);
		for (const query of ['"2015"', '2010s', 'aime 2015', 'geometry 2015', '2015 points', '1066']) {
			expect(words(query), query).toEqual([]);
		}
	});

	it('are never more than four papers; of more the year on the page of the contest is the way', () => {
		const fivePapersOf = (slug: string, shortName: string, editionTitle: string) =>
			createDirectory({
				topics: [],
				mathematics: [],
				competitions: [
					{
						slug,
						names: [{ name: shortName, yearFrom: null, yearTo: null }],
						shortName,
						name: shortName,
						partNames: [],
						problemCount: 5
					}
				],
				papers: ['1', '2', '10', '3', '4'].map((name) => ({
					slug: `${slug}-2020-${name}`,
					competition: slug,
					year: 2020,
					names: [`2020 ${name}`],
					title: `${editionTitle} Set ${name}`,
					editionTitle,
					isPaper: true,
					problemCount: 1,
					fullCount: null
				}))
			});
		const many = fivePapersOf('aime', 'AIME', '2020 AIME');
		const offers = many.offers({ competitions: ['aime'], yearFrom: 2020, yearTo: 2020 });
		expect(offers).toEqual([
			{ kind: 'year', slug: 'aime', name: '2020 AIME', year: 2020, paperCount: 5 }
		]);
		expect(many.offers({ q: 'aime set' })).toEqual([]);
		expect(
			fivePapersOf('tot', 'Tournament of Towns', 'Tournament of Towns 2019/20').offers({
				q: 'tournament of towns 2020'
			})
		).toEqual([
			{ kind: 'year', slug: 'tot', name: 'Tournament of Towns 2019/20', year: 2020, paperCount: 5 }
		]);
	});
});

describe('suggestions', () => {
	const suggested = (typed: string, chosen: ProblemFilters = {}) =>
		directory.suggest(typed, chosen).map(({ name }) => name);
	const first = (typed: string, chosen: ProblemFilters = {}) => directory.suggest(typed, chosen)[0];

	it('are the contests, papers and topics that begin so', () => {
		expect(suggested('usa').slice(0, 3)).toEqual(['USAMO', 'USA TST', 'USAJMO']);
		expect(suggested('cyc quad')).toEqual(['Cyclic quadrilaterals']);
		expect(suggested('aime 20').slice(0, 2)).toEqual(['2020 AIME I', '2020 AIME II']);
		expect(suggested('2015 aime')).toEqual(['AIME · 2015', '2015 AIME I', '2015 AIME II']);
		expect(suggested('geome')[0]).toBe('Geometry');
	});

	it('answer to the other names of a contest or topic', () => {
		expect(suggested('american inv')).toEqual(['AIME']);
		expect(suggested('vieta j')).toEqual(['Infinite descent and Vieta jumping']);
		expect(suggested('kurs')).toEqual(['Kürschák']);
	});

	it('go on after what is a name already', () => {
		expect(first('usamo geo')).toEqual({
			kind: 'topic',
			name: 'USAMO · Geometry',
			detail: null,
			// in words, so that the next thing typed takes their place
			href: '/search?q=USAMO+Geometry'
		});
		expect(first('usamo 2015 ineq').href).toBe('/search?q=USAMO+2015+Inequalities');
		expect(first('usamo since 2010 ineq')).toMatchObject({
			name: 'USAMO · since 2010 · Inequalities',
			href: '/search?q=USAMO+since+2010+Inequalities'
		});
		expect(first('geometry in usamo').name).toBe('USAMO · Geometry');
	});

	it('say what they are and where they lead', () => {
		expect(first('aime 2020 i')).toEqual({
			kind: 'paper',
			name: '2020 AIME I',
			detail: '15 problems',
			href: '/contest/aime-2020-i'
		});
		expect(first('imo')).toMatchObject({
			kind: 'competition',
			detail: 'International Mathematical Olympiad',
			href: '/search?q=IMO'
		});
		expect(first('cyclic q')).toMatchObject({ kind: 'topic', detail: 'Geometry' });
	});

	it('are no contest without a paper of the years before it', () => {
		expect(suggested('2015 imo')[0]).toBe('IMO · 2015');
		expect(suggested('2019 imo')).not.toContain('IMO · 2019');
	});

	it('end with the words themselves when they name a topic or are a year', () => {
		const last = (typed: string, chosen?: ProblemFilters) =>
			directory.suggest(typed, chosen ?? {}).at(-1);
		expect(last('cyclic quadrilateral')).toEqual({
			kind: 'words',
			name: '“cyclic quadrilateral”',
			detail: 'in the text of a problem',
			href: '/search?q=%22cyclic+quadrilateral%22'
		});
		expect(last('circles', { competitions: ['usamo'] })?.href).toBe(
			'/search?q=%22circles%22&competition=usamo'
		);
		expect(last('2015')).toMatchObject({ name: '“2015”', href: '/search?q=%222015%22' });
		expect(last('usamo')?.kind).toBe('competition');
	});

	it('keep the filters beside the query', () => {
		const chosen = { competitions: ['usamo'], yearFrom: 2010, q: 'cir' };
		expect(first('circles', chosen).href).toBe('/search?q=Circles&competition=usamo&from=2010');
	});

	it('are filters where the words alone would say something else', () => {
		// "RMM" is both the contest and its shortlist
		expect(first('romanian master of mathematics').href).toBe('/search?competition=rmm');
	});

	it('are of one contest: after its name none follows', () => {
		expect(directory.suggest('usamo im', {}).map(({ kind }) => kind)).not.toContain('competition');
	});

	it('put one name for all of it before two for its parts', () => {
		const names = suggested('number theo');
		expect(names[0]).toBe('Number theory');
	});

	it('are none for a letter, a quoted text and what has no name', () => {
		for (const typed of ['', 'a', ' ', '"geometry', 'zzzz', 'usamo zzzz']) {
			expect(suggested(typed), typed).toEqual([]);
		}
	});

	it('are never more than eight, four of a kind', () => {
		const all = ['in', 'am', 'co', 'ge', '20', 'imo 2', 'aime 2'].map((typed) =>
			directory.suggest(typed, {}).map(({ kind }) => kind)
		);
		expect(Math.max(...all.map((kinds) => kinds.length))).toBe(8);
		for (const kinds of all) {
			for (const kind of new Set(kinds)) {
				expect(kinds.filter((other) => other === kind).length).toBeLessThanOrEqual(4);
			}
		}
	});
});

describe('the topics near a query', () => {
	const near = (q: string) =>
		directory.offers({ q }).flatMap((offer) => (offer.kind === 'topic' ? offer.name : []));

	it('are those it names but for a plural', () => {
		expect(near('semicircle')).toEqual([]);
		expect(near('circle')).toEqual(['Circles']);
		expect(near('triangle')).toEqual(['Triangles']);
	});

	it('are those of a theorem, which is looked for in the texts', () => {
		for (const [theorem, topic] of [
			['ceva', 'Concurrency and collinearity'],
			['Desargues', 'Projective geometry'],
			['Zsigmondy’s theorem', 'Orders and primitive roots']
		]) {
			expect(near(theorem), theorem).toEqual([topic]);
			expect(directory.understand({ q: theorem }), theorem).toEqual({ q: theorem });
		}
	});

	it('are understood in several words with any plural', () => {
		const topicOf = (q: string) => directory.understand({ q }).topics;
		expect(topicOf('prime number')).toEqual(topicOf('prime numbers'));
		expect(topicOf('radical axis')).toEqual(['geometry/circles/power-of-a-point']);
		expect(topicOf('perfect square')).toEqual(topicOf('perfect squares'));
		expect(topicOf('markov chain')).toEqual(topicOf('markov chains'));
	});
});

it('puts the misspelled name of a topic or contest right', () => {
	expect(directory.correct('pigenhole')).toBe('pigeonhole');
	expect(directory.correct('putnum geometri')).toBe('putnam geometry');
	expect(directory.correct('windmill')).toBeNull();
});
