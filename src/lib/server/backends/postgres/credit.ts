/** Credit lines, licences and paper names, put together from what the schema stores. Pure. */

import { shortName } from '../../../credit.ts';
import type { Licence, LicenceLayer } from '../../../vodb-model.ts';
import type { Source } from './registry.ts';

/** One rights record, with the name of its holder. */
export interface Terms {
	holder: string | null;
	/** Credit line with placeholders, see `creditLine`. */
	attribution: string | null;
	license: string | null;
	licenseUrl: string | null;
	/** Whether reuse is allowed on the condition that credit is given (class `attribute`). */
	asksForCredit: boolean;
}

/** What the placeholders of a credit line stand for; see the comment on `vodb.rights.attribution`. */
export interface Citation {
	/**
	 * Title of the appearance: `2018 AMC 10A Problem 8`; the name of the paper when the number is
	 * not known, of the competition when the paper is not. What is not known is empty below.
	 */
	title: string;
	collection: string;
	/** Name of the edition: `2018`, `52nd`. */
	edition: string;
	/** Names of the nodes between the edition and the problem: `A`. */
	part: string;
	label: string;
	year: number | null;
}

/** A place of a problem. */
export interface Place {
	citation: Citation;
	/** The terms recorded for the paper, else for its competition. */
	rights: Chain<Terms>;
}

/**
 * Fills a credit line. An empty placeholder takes the space before it with it, and so does one the
 * schema does not define: braces mean nothing to a reader.
 */
export function creditLine(template: string, citation: Citation): string {
	const values = new Map(Object.entries({ ...citation, year: citation.year?.toString() ?? '' }));
	return template
		.replace(/( ?)\{([a-z_]+)\}/g, (_, space: string, name: string) => {
			const value = values.get(name);
			return value ? space + value : '';
		})
		.trim();
}

/** The rights records a text stands under, by the hand they come from. One may stand for two. */
export type Chain<T> = Record<LicenceLayer, T | null>;

const LAYERS: LicenceLayer[] = ['holder', 'intermediary', 'copy'];

/** The records of a chain from the holder down, each once, under the first layer it stands for. */
function eachOnce<T>(chain: Chain<T>): { layer: LicenceLayer; record: T }[] {
	const seen = new Set<T>();
	return LAYERS.flatMap((layer) => {
		const record = chain[layer];
		if (record === null || seen.has(record)) return [];
		seen.add(record);
		return { layer, record };
	});
}

/** Where a data set is kept, "(owner/repository)". The page of a problem has a link to it instead. */
const REPOSITORY = / \([\w.-]+\/[\w.-]+\)/g;

/** A sentence for some years alone, at the end of a credit line: "1985-2000: first published in ...". */
const FOR_YEARS = /(?<=\. )(\d{4})-(\d{4}): (.+)$/;

const LEADING_TITLE = /^\{title\}\.\s*/;

/** What a hand did for the text, which the registry says in many ways, in the words of the site. */
const OPENINGS: [RegExp, string][] = [
	[/^Transcription: (?=AoPS )/, 'Text from the '],
	[/^(?:Transcription|Index data): |^(?:Data|Text) via /, 'Text from '],
	[/^(?:Labels|Tags): /, 'Topics from '],
	[/^Labels and extraction: /, 'Text and topics from ']
];
const FROM = /^(?:Text|Topics|Text and topics) from /;

/** A bare "owner/repository" says nothing to a reader: it is the end of the address of the source. */
function withName(line: string, { name, url }: Source): string {
	const path = url && new URL(url).pathname.split('/').filter(Boolean).slice(-2).join('/');
	return path?.includes('/')
		? line.replace(`dataset ${path}`, path).replace(path, shortName(name))
		: line;
}

const isUnder = (record: Terms, { rights: { holder } }: Place): boolean =>
	holder !== null &&
	(holder === record || (holder.holder !== null && holder.holder === record.holder));

/**
 * What the line of `record` is about: a notice belongs to one contest, and so do its year and its number. That is
 * the place on the page where its paper stands under these terms, else the first other one that does. Terms of a
 * single year are another record of the same holder. Of a contest we do not know as a place we cannot say the year.
 */
function placeUnder(record: Terms, shown: Place, places: Place[]): Citation {
	const inOrder = [shown, ...places];
	const place =
		inOrder.find(({ rights }) => rights.holder === record) ??
		inOrder.find((other) => isUnder(record, other));
	return place?.citation ?? { ...shown.citation, year: null };
}

/** A credit line as the site prints it: below `title`, which it does not repeat. */
function plainLine(template: string, citation: Citation, title: string): string {
	const line = creditLine(
		(citation.title === title ? template.replace(LEADING_TITLE, '') : template)
			.replace(REPOSITORY, '')
			.replace(FOR_YEARS, (whole, from: string, to: string, sentence: string) => {
				const { year } = citation;
				if (year === null) return whole;
				if (year < Number(from) || year > Number(to)) return '';
				return sentence[0].toUpperCase() + sentence.slice(1);
			}),
		citation
	);
	const [pattern, words] = OPENINGS.find(([opening]) => opening.test(line)) ?? [];
	return pattern && words ? line.replace(pattern, words) : line;
}

/** The lines one after the other, each once. What came from several hands is said in one sentence. */
function joined(lines: string[]): string | null {
	const sentences: string[] = [];
	for (const line of new Set(lines.filter(Boolean))) {
		const from = FROM.exec(line)?.[0];
		const before = sentences.at(-1);
		if (from && before?.startsWith(from) && before.endsWith('.')) {
			sentences[sentences.length - 1] = `${before.slice(0, -1)}; ${line.slice(from.length)}`;
		} else sentences.push(line);
	}
	return sentences.join(' ') || null;
}

/** What a credit is made of, besides the rights records. */
export interface Credited {
	/** The place on the page. */
	shown: Place;
	/** Every place of the problem. */
	places: Place[];
	/** The place the text comes from; `null` where no text is on file. */
	source: Source | null;
}

/** The line of the contest in the title, where the text is that of another contest the problem was set in. */
function titleLine({ holder }: Chain<Terms>, { shown, places }: Credited): string | null {
	const { citation, rights } = shown;
	if (!holder || isUnder(holder, shown) || !places.some((other) => isUnder(holder, other))) {
		return null;
	}
	return rights.holder?.attribution
		? plainLine(rights.holder.attribution, citation, citation.title)
		: null;
}

/** The lines of some records of a chain. They begin with the contest in the title. */
function linesOf(records: Terms[], chain: Chain<Terms>, credited: Credited): string[] {
	const { shown, places, source } = credited;
	const own = titleLine(chain, credited);
	const lines = records.flatMap((record) => {
		if (record.attribution === null) return [];
		const citation = placeUnder(record, shown, places);
		const line = plainLine(record.attribution, citation, shown.citation.title);
		// a data set with a line for its topics alone gave us the text as well, unless another hand did
		const isOfText = record === chain.copy && chain.intermediary === null;
		const whole = isOfText ? line.replace(/^Topics from /, 'Text and topics from ') : line;
		const named = source ? withName(whole, source) : whole;
		const isOther = own && record === chain.holder && LEADING_TITLE.test(record.attribution);
		return isOther ? `Text as in ${named}` : named;
	});
	return own ? [own, ...lines] : lines;
}

/**
 * The credit of every hand the text went through. The source is always named: by the line of its own
 * rights record, else by its name. `null` where nothing is known of either.
 */
export function creditOf(chain: Chain<Terms>, credited: Credited): string | null {
	const lines = linesOf(
		eachOnce(chain).map(({ record }) => record),
		chain,
		credited
	);
	const isNamed = !credited.source || Boolean(chain.copy?.attribution);
	return joined(isNamed ? lines : [...lines, `Text from ${shortName(credited.source!.name)}.`]);
}

/**
 * Licences that ask for no credit beside a text: CC0 asks for none at all, the other two for a
 * notice that goes with the work as a whole. The full credit has all three.
 */
const NO_CREDIT_BESIDE_TEXT = new Set(['CC0-1.0', 'MIT', 'Apache-2.0']);

/**
 * The credit under a text in a list: that of the holder, and of another hand only where its terms ask
 * for credit wherever the text is shown.
 */
export const listCreditOf = (chain: Chain<Terms>, credited: Credited): string | null =>
	joined(
		linesOf(
			eachOnce(chain).flatMap(({ layer, record }) => {
				const isDemanded = record.asksForCredit && !NO_CREDIT_BESIDE_TEXT.has(record.license ?? '');
				return layer === 'holder' || isDemanded ? record : [];
			}),
			chain,
			credited
		)
	);

/** The licences a text stands under. */
export const licencesOf = (chain: Chain<Terms>): Licence[] =>
	eachOnce(chain).flatMap(({ layer, record: { license, licenseUrl } }) =>
		license === null ? [] : { layer, name: license, url: licenseUrl }
	);

/**
 * What tells a paper from the others of its contest and year: `A`, `Fall A`, `2018/19 Round 1`; `null` when the year
 * says it all. `edition` is the name of its edition, `part` that of the paper within it (`vodb.sources.part`).
 */
export function paperOf(edition: string, part: string | null, year: number | null): string | null {
	const sitting = edition.replace(new RegExp(`^${year}(?= |$)`), '').trim();
	return [sitting, part].filter(Boolean).join(' ') || null;
}
