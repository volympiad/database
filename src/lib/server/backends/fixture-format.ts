/**
 * Shape of `.fixture/vodb.json`, written by `scripts/build-fixture.ts` and read by the fixture
 * backend. It is a set of flat tables, the way a relational schema would hold the same data.
 */
import type { StoredAnswerType } from '../../catalogue/answer-types.ts';
import type {
	Answer,
	Competition,
	Contest,
	DisplayPolicy,
	Id,
	LanguageCode,
	Organisation,
	Provenance,
	Topic
} from '../../vodb-model.ts';

/** Raised whenever the shape or the meaning of the file changes. */
export const FIXTURE_VERSION = 8;

export interface FixtureStatement {
	language: LanguageCode;
	/** Source of truth: plain text with TeX between `$...$` / `$$...$$`. Used for text search. */
	source: string;
	/** Sanitised HTML with KaTeX markup and `<figure data-asset="ID"></figure>` placeholders. */
	html: string;
}

/** As served, except that the file also holds `hidden` problems, and no address of a source. */
export interface FixtureProvenance extends Omit<
	Provenance,
	'credit' | 'displayPolicy' | 'sourceHome'
> {
	displayPolicy: DisplayPolicy;
	/** Ready-to-print credit line, the same in a list and on the page of the problem. */
	attribution: string;
}

export interface FixtureProblem {
	id: Id;
	/** As stored; what the problem asks for is `askedTypeOf`. */
	answerType: StoredAnswerType | null;
	requiresProof: boolean;
	/** Read off its first appearance. */
	difficulty: number | null;
	/** Topic slugs. */
	topics: string[];
	provenance: FixtureProvenance;
	/** Original language first. */
	statements: FixtureStatement[];
	/** Kept out of every list and detail response; only `revealAnswer` reads it. */
	answer: Answer | null;
}

export interface FixtureAppearance {
	problemId: Id;
	competitionId: Id;
	/** A contest of that competition; `null` when the paper is not known. */
	contestId: Id | null;
	/** `null` when the number is not known, as it is without a contest. */
	label: string | null;
	printedLabel: string | null;
	ordinal: number | null;
	primary: boolean;
	sourceUrl: string | null;
}

export interface FixtureAsset {
	id: Id;
	kind: 'asymptote' | 'image';
	alt: string;
	/** Of its drawing, in CSS pixels. Absent where there is none, and a placeholder is served. */
	size?: { width: number; height: number };
}

/** As served, with the other names it goes by. */
export interface FixtureCompetition extends Competition {
	aliases: string[];
}

export interface FixtureContest extends Contest {
	/** Title of the edition it is of: `2018 AMC 10`. */
	editionTitle: string;
	/** See `ContestSummary`; absent where it is not known. */
	fullCount?: number;
}

export interface FixtureData {
	version: number;
	meta: {
		builtAt: string;
		/** Fingerprint of the conversion code that wrote the file; see `scripts/build-fixture.ts`. */
		builder: string;
		source: string;
		/** Row counts and conversion statistics, for the build log and the README. */
		counts: Record<string, number>;
	};
	topics: Topic[];
	organisations: Organisation[];
	competitions: FixtureCompetition[];
	contests: FixtureContest[];
	problems: FixtureProblem[];
	appearances: FixtureAppearance[];
	assets: FixtureAsset[];
	/** Old public slugs (`AMC10-2018-A-8`) to problem ids. */
	aliases: Record<string, Id>;
}
