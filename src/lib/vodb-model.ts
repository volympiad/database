/**
 * The VODB data model: the shape a clean problems schema has, independent of any backend.
 *
 *   Organisation > Competition > Contest (one paper of one edition) > Appearance > Problem
 *
 * What is known of a problem's place may stop short: at the paper when its number is not known, at
 * the competition when the paper is not. It is listed there like any other problem.
 *
 * A `Problem` is canonical: when the same problem was set in two papers (AMC 10 and AMC 12 share
 * about 400) it is ONE problem with two appearances. Statements are stored per language, already
 * rendered to sanitised HTML by the ingest pipeline. Answers never travel with a problem: they
 * are only reachable through `revealAnswer`.
 *
 * This module has nothing server-only in it, so pages, components, the server and the build scripts all
 * take their types and constants from here. Reading the data is `server/vodb.ts`.
 */
import type { AnswerKind, StoredAnswerType } from './catalogue/answer-types.ts';

// ─────────────────────────────────────────────────────────────── constants

export const SORT_KEYS = ['relevance', 'known', 'newest', 'oldest', 'easiest', 'hardest'] as const;

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

/** Difficulty is one scale across every competition. */
export const DIFFICULTY_MIN = 1;
export const DIFFICULTY_MAX = 10;

// ───────────────────────────────────────────────────────────────── scalars

/** Opaque primary key. Never shown to users; slugs are the public identifiers. */
export type Id = string;

/** BCP 47 language tag, lower case: `en`, `fr`, `zh-hans`. */
export type LanguageCode = string;

/** The language of the site: a text in it is shown before the original, and found before any other. */
export const SITE_LANGUAGE: LanguageCode = 'en';

/** ISO 3166-1 alpha-2 country code, upper case. */
export type CountryCode = string;

/**
 * What the site is allowed to show of a problem.
 *  - `full`       statement and figures are displayed
 *  - `link_only`  metadata is displayed, the statement is not; readers are sent to the source
 *  - `hidden`     the problem is not served at all (backends never return it)
 */
export type DisplayPolicy = 'full' | 'link_only' | 'hidden';

/** The policies of problems a backend returns. */
export type ServedPolicy = Exclude<DisplayPolicy, 'hidden'>;

// ──────────────────────────────────────────────────────────────── taxonomy

export interface Topic {
	/** The path from its subject down: `geometry`, `geometry/trigonometry`. */
	slug: string;
	name: string;
	/** Slug of the parent topic, `null` for a top-level subject. */
	parent: string | null;
}

// ─────────────────────────────────────────────────── organisation > contest

export interface Organisation {
	id: Id;
	slug: string;
	name: string;
	shortName: string;
	/** `null` for international bodies. */
	country: CountryCode | null;
	url: string | null;
}

export interface Competition {
	id: Id;
	/** Globally unique, used in URLs: `amc10`. */
	slug: string;
	/** `null` when nobody has established who runs it. */
	organisationId: Id | null;
	name: string;
	shortName: string;
}

/**
 * One paper: a single sitting of one edition of a competition. An edition (a year) has one
 * contest for most competitions and several where there are parallel or successive papers
 * (AMC 10 A and B, AIME I and II, olympiad day 1 and day 2).
 */
export interface Contest {
	id: Id;
	/** The competition's slug, the edition and the paper: `amc10-2018-a`, `imo-2019`. */
	slug: string;
	competitionId: Id;
	/** The edition; `null` when its year is not known. */
	year: number | null;
	/** Paper label within the edition (`A`, `II`, `Fall B`, `Day 1`); `null` when there is one paper. */
	paper: string | null;
	/** Display name: `2018 AMC 10A`. */
	name: string;
	/** ISO date the paper was sat, only when actually known. */
	date: string | null;
}

/** The minimum needed to name and link a contest. */
export interface ContestRef {
	slug: string;
	name: string;
	year: number | null;
	paper: string | null;
}

/** A problem's place in a competition, as deep as it is known. */
export interface Appearance {
	competition: { slug: string; shortName: string };
	/** `null` when nobody has established who runs the competition. */
	organisation: { slug: string; shortName: string } | null;
	/** `null` when the paper is not known. */
	contest: ContestRef | null;
	/** Number as cited: `8`, `A3`, `2b`. `null` when it is not known. */
	label: string | null;
	/**
	 * How the source marks a problem without a `label`, in its own words: `O9`, `Day 2 P1`,
	 * `1988 Tournament of Towns`. `null` when it says nothing, and when there is a `label`.
	 */
	printedLabel: string | null;
	/** 1-based position used for ordering; `null` when the source gives none. */
	ordinal: number | null;
	/**
	 * Resolves to the problem. With a `label` the slug of the contest and the label, in lower case:
	 * `amc10-2018-a-8`, `imo-2019-3`. Without one, the canonical slug of the problem.
	 */
	slug: string;
	/** Where this appearance can be read at its source. */
	sourceUrl: string | null;
}

// ───────────────────────────────────────────────────────────────── problem

/**
 * Whose terms a licence is. A text passes through up to three hands, and each may state its own.
 *  - `holder`        who owns the problem
 *  - `intermediary`  who transcribed, translated or edited the text
 *  - `copy`          who published the collection it was taken from
 */
export type LicenceLayer = 'holder' | 'intermediary' | 'copy';

export interface Licence {
	layer: LicenceLayer;
	/** SPDX identifier or short name. */
	name: string;
	url: string | null;
}

/** Where a statement came from and what may be done with it. One per problem. */
export interface Provenance {
	/** Human name of the source the text was taken from. */
	sourceName: string;
	/** Address of that source as a whole. */
	sourceHome: string | null;
	/** Where the text can be read at the source. */
	sourceUrl: string | null;
	/** ISO date the source was read. */
	retrievedAt: string | null;
	/** Who owns the problem (usually the organiser). */
	rightsHolder: string | null;
	/**
	 * Ready-to-print credit of every hand the text went through, the source included, for the page of
	 * the problem, which makes links of the names in it. `null` when nothing is known of any.
	 */
	credit: string | null;
	/** The licences that are stated, holder first. A layer that is absent states none. */
	licences: Licence[];
	displayPolicy: ServedPolicy;
}

/** A problem as it appears in lists. */
export interface ProblemSummary {
	id: Id;
	/**
	 * Canonical slug: that of the primary appearance (`amc12-2018-a-8`), or a permanent code when
	 * the problem has no number there.
	 */
	slug: string;
	/**
	 * The appearance this listing is about: the one that matched the search filters, the one in
	 * the paper being listed, the one the requested slug names - otherwise the primary one.
	 * Link to `/problem/{appearance.slug}`.
	 */
	appearance: Appearance;
	/**
	 * Title of `appearance`: `2018 AMC 10A Problem 8`; without a number there `HMMT 2020, Guts Round 7`
	 * from the mark of the source where that says something, else that of its paper, `IMO 1999 Day 1`.
	 */
	title: string;
	/** `null` when it is not known. What it is called is in `catalogue/answer-types.ts`. */
	answerType: StoredAnswerType | null;
	/**
	 * `DIFFICULTY_MIN` to `DIFFICULTY_MAX` with one decimal. It is read off a table, by the contest, its year and the
	 * place of the problem there, never judged for a single problem.
	 */
	difficulty: number | null;
	/** The subjects its topics belong to, each once, the main one first. */
	subjects: Pick<Topic, 'slug' | 'name'>[];
	/** Most specific topics, the most important first where that is known. Possibly empty. */
	topics: Topic[];
	/** Languages a statement exists in, the original first where it is on file. */
	languages: LanguageCode[];
	displayPolicy: ServedPolicy;
	/** Language of `statementHtml`, `null` when no text is on file in any language. */
	statementLanguage: LanguageCode | null;
	/**
	 * Whether that is the text shown when no language is asked for: the English one, else the original.
	 * A list shows another one when its filters ask for a language, and when the words searched for
	 * are found only there.
	 */
	isDefaultText: boolean;
	/**
	 * Sanitised, pre-rendered statement (KaTeX markup, figures resolved to `<img>`). `null` when
	 * the statement is not shown: `displayPolicy` is `link_only`, or it is `full` and no text is
	 * on file. Safe to insert with `{@html}`.
	 */
	statementHtml: string | null;
	/**
	 * Ready-to-print credit that goes wherever the statement does: that of the rights holder, and
	 * of others whose terms demand it beside the text. `null` when there is none. The page of the
	 * problem prints all of it, see `Provenance.credit`.
	 */
	attribution: string | null;
}

export interface SolutionLink {
	url: string;
	/** "Official solution", or "Solution at" and the site. */
	label: string;
}

export interface ProblemDetail extends ProblemSummary {
	/** Every place the problem is known to have been set in, primary first. */
	appearances: Appearance[];
	provenance: Provenance;
	/** The language the problem was set in; `null` when that is not known or the text not on file. */
	originalLanguage: LanguageCode | null;
	/**
	 * Whether `revealAnswer(id)` has an answer to show. Never for a proof, also where a result is on file: that
	 * alone is not what the problem asks for.
	 */
	hasAnswer: boolean;
	/** Where a solution can be read. We show none ourselves: Judge does. */
	solutionLink: SolutionLink | null;
	/** Neighbours of `appearance` in its paper. */
	previous: { slug: string; label: string | null } | null;
	next: { slug: string; label: string | null } | null;
}

type ChoiceType = Extract<StoredAnswerType, `select:${string}`>;

/** An answer key. Only ever returned by `revealAnswer`, which is asked where a problem `hasAnswer`. */
export type Answer = {
	/**
	 * Every value that earns the mark, canonical form first. Choice labels for multiple choice
	 * (`C`), decimal digits for integers (`80`, not `080`).
	 */
	accepted: string[];
	/** Official remark on the key, e.g. "both were accepted". */
	note: string | null;
} & (
	| {
			type: ChoiceType;
			/** Choice labels in printed order. */
			choices: string[];
	  }
	| { type: Exclude<StoredAnswerType, ChoiceType | 'proof'>; choices: null }
);

// ─────────────────────────────────────────────────────────────────── search

export type SortKey = (typeof SORT_KEYS)[number];

/** Every field is optional; an absent field does not constrain the result. */
export interface ProblemFilters {
	/**
	 * An address or code of a problem, the name of a paper or competition in any usual spelling
	 * (`2018 AMC 10A Problem 8`, `ISL 2010 N5`), or words of titles and statements, TeX source
	 * included, all of which must match. Problems found by name come first, in the order of their paper.
	 */
	q?: string;
	/** Competition slugs; a problem matches when ANY of its appearances is in one of them. */
	competitions?: string[];
	/** Inclusive edition range, matched against any appearance. */
	yearFrom?: number;
	yearTo?: number;
	/** Topic slugs; a parent topic matches its descendants. A problem of ANY of them matches ... */
	topics?: string[];
	/** ... or, with this, only one that is about all of them. */
	everyTopic?: boolean;
	/** Inclusive range on `difficulty.value`. Setting either bound excludes unrated problems. */
	difficultyMin?: number;
	difficultyMax?: number;
	answerTypes?: AnswerKind[];
	/**
	 * Only problems with a statement in this language; also selects the statement returned. Without
	 * it, `q` is looked for in the texts of every language.
	 */
	language?: LanguageCode;
	/** Defaults to `relevance` when `q` is set, to `newest` within competitions, else to `known`. */
	sort?: SortKey;
}

export interface PageRequest {
	/**
	 * Opaque keyset cursor from a previous page (`nextCursor` or `prevCursor`). A cursor that
	 * cannot be used - malformed, made for another sort order, or pointing past the end of the
	 * list - is ignored and the first page is returned; compare `Page.cursor` to notice.
	 */
	cursor?: string | null;
	/** Page size, clamped to 1..MAX_PAGE_SIZE. */
	limit?: number;
}

export interface Page<T> {
	items: T[];
	/**
	 * The canonical cursor of THIS page, `null` for the first page. It is the same string no
	 * matter how the page was reached, so it differs from the cursor that was asked for when
	 * that one was a `prevCursor`, was stale, or was unusable. Callers that put cursors in
	 * URLs redirect to it: one page, one address.
	 */
	cursor: string | null;
	/** Cursor for the page after this one, `null` on the last page. */
	nextCursor: string | null;
	/** Cursor for the page before this one, `null` on the first page. */
	prevCursor: string | null;
	/** Number of matches across all pages, or `null` when the backend does not count. */
	total: number | null;
	/** Number of matches on the pages before this one: 20 on a second page of twenty. */
	start: number;
	/** Whether nothing has all the words asked for: these are the problems with the most of them. */
	isClosest: boolean;
}

// ─────────────────────────────────────────────────────────────────── browse

export interface ContestSummary extends Contest {
	/** Problems of it that are held. */
	problemCount: number;
	/** How many it had when it was set; `null` when that is not known. */
	fullCount: number | null;
	/**
	 * `false` for the problems known to be of a year and of none of its papers: they have an address
	 * like a paper, and no page may list them as one.
	 */
	isPaper: boolean;
}

export interface CompetitionSummary extends Competition {
	/** Papers of which a problem is held, those with `isPaper` false included. */
	contestCount: number;
	/** Problems of the competition, those whose paper is not known included. */
	problemCount: number;
	firstYear: number | null;
	lastYear: number | null;
	/** Other names it goes by, abbreviations and foreign names included, for finding it. */
	aliases: string[];
}

/** The competitions of one organisation, or those of one country whose organiser is not known. */
export interface CompetitionGroup {
	organisation: Organisation | null;
	/** `null` for international competitions, and when it is not known. */
	country: CountryCode | null;
	competitions: CompetitionSummary[];
}

export interface CompetitionDetail extends CompetitionSummary {
	organisation: Organisation | null;
	/**
	 * Newest first, undated ones last; each edition lists its papers in sitting order, and then what
	 * is of none of them.
	 */
	editions: { year: number | null; contests: ContestSummary[] }[];
}

/** How long the contestants have. */
export interface TimeGiven {
	minutes: number;
	/** `false` when it is what the contest usually gives, and nobody has seen it stated for this paper. */
	isOfficial: boolean;
}

/** A problem at its place in a paper. */
export interface ContestEntry {
	/** Its number as printed, "7" or "B2"; `null` when it has none. */
	label: string | null;
	ordinal: number | null;
	problem: ProblemSummary;
	/** See `ProblemDetail`. */
	hasAnswer: boolean;
}

export interface ContestDetail extends ContestSummary {
	competition: Competition;
	organisation: Organisation | null;
	/**
	 * Problems in printed order, then those whose number is not known. A problem shared with
	 * another paper is listed here too.
	 */
	entries: ContestEntry[];
	/** Neighbouring papers of the same competition, in chronological order. */
	previous: ContestRef | null;
	next: ContestRef | null;
	/** The other papers of its year, in sitting order. */
	sameYear: ContestRef[];
	/** The paper of the same name, "AIME I", in the nearest years before and after that have one. */
	yearBefore: ContestRef | null;
	yearAfter: ContestRef | null;
	/** The time for the whole paper; `null` when it is not known, and when each of its days has its own. */
	time: TimeGiven | null;
	/** The days it was sat on, or the sessions of one day, in order. Empty for a paper sat at once. */
	days: { name: string; time: TimeGiven | null }[];
}

/** The text of a problem as it is kept, before it is typeset. */
export interface StatementSource {
	/** Markdown with TeX in it; figures are `![](figure:KEY)`. */
	body: string;
	/** Answer options in printed order. `body` is `null` for one that is only a label. */
	options: { label: string; body: string | null }[];
}

/** A topic with the number of its problems, those of the topics below it included. */
export interface TopicFacet extends Topic {
	problemCount: number;
}

/** What a search is near to, to go there in one step: a paper that it names, or a topic. */
export type Offer =
	| { kind: 'paper'; slug: string; name: string; problemCount: number; fullCount: number | null }
	| { kind: 'topic'; slug: string; name: string; problemCount: number }
	| { kind: 'competition'; slug: string; name: string; paperCount: number }
	/** The papers of one year, on the page of the contest. */
	| { kind: 'year'; slug: string; name: string; year: number; paperCount: number }
	/** Another contest that the name in the query may have meant, and the same search there. */
	| { kind: 'namesake'; slug: string; name: string; search: ProblemFilters }
	/** What was typed as it stands in the texts, where it has been read as something else. */
	| { kind: 'words'; name: string; search: ProblemFilters };

/** What somebody may be about to type. */
export interface Suggestion {
	/** `words`: what was typed as it stands, for whoever means no topic by it. */
	kind: 'competition' | 'paper' | 'topic' | 'words';
	/** With what has been typed before it: "USAMO · Geometry". */
	name: string;
	/** The full name of a contest, the subject of a topic, the size of a paper. */
	detail: string | null;
	/** The page of the paper, or the search it leads to. */
	href: string;
}

/** Everything the search filter panel offers, with the bounds of what exists. */
export interface Facets {
	/** `organisation` is its short name, `null` when it is not known. */
	competitions: { slug: string; shortName: string; name: string; organisation: string | null }[];
	topics: TopicFacet[];
	/** In the order of `ANSWER_KINDS`. */
	answerTypes: AnswerKind[];
	languages: LanguageCode[];
	years: { min: number; max: number } | null;
	difficulty: { min: number; max: number } | null;
}

/** The size of the database. */
export interface DatabaseStats {
	problems: number;
	contests: number;
	competitions: number;
	/** Which backend answered, for `/healthz` and for debugging. */
	backend: 'fixture' | 'postgres';
}

/**
 * One source of statements with the licence of its own work on them. `/rights` prints this list, so
 * what the site says about its sources is what the data says.
 */
export interface SourceSummary {
	name: string;
	/** Address of the source as a whole. */
	url: string | null;
	/** Usually one or none: that of the layer `copy`. */
	licences: Pick<Licence, 'name' | 'url'>[];
	/** Problems served from this source (hidden ones are not counted anywhere). */
	problems: number;
}

/** Bytes of a self-hosted figure. Only backends that serve their own assets return one. */
export interface AssetFile {
	contentType: string;
	body: Uint8Array<ArrayBuffer>;
}
