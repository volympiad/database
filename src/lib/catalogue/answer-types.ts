/**
 * What each kind of answer is called and how it is given: the one place these names are written. Judge, Database and
 * Arena copy this file, so it imports nothing.
 *
 * The library tells more types apart than anybody who solves a problem does: a fraction, a root and a list of numbers
 * are all "Numerical".
 */

/** `vodb.answer_type`. */
export type StoredAnswerType =
    | "select:single"
    | "select:multiple"
    | "number:integer"
    | "number:rational"
    | "number:real"
    | "number:estimate"
    | "expression:scalar"
    | "expression:tuple"
    | "expression:set"
    | "text:exact"
    | "text:free"
    | "proof"
    | "parts";

/** A problem in parts has no type to name: each part has its own. */
export type NamedAnswerType = Exclude<StoredAnswerType, "parts">;

export type AnswerKind = "multiple-choice" | "integer" | "numerical" | "short-answer" | "proof";

export interface AnswerTypeInfo {
    kind: AnswerKind;
    /** Stands in rows, filters and tables, and at the answer itself, see `answerLine`. */
    name: string;
    /** What nobody would guess from the name, said beside it at the answer. */
    note: string | null;
    /** What can be typed, said at the field. */
    hint: string | null;
}

const multipleChoice = (note: string | null): AnswerTypeInfo => ({ kind: "multiple-choice", name: "Multiple choice", note, hint: null });
const numerical = (hint: string | null): AnswerTypeInfo => ({ kind: "numerical", name: "Numerical", note: null, hint });
const EXACT = numerical("Exact, like 3/4 or 2sqrt5");
const SHORT_ANSWER: AnswerTypeInfo = { kind: "short-answer", name: "Short answer", note: null, hint: null };

/** In the order in which a filter offers their kinds. */
export const ANSWER_TYPES: Readonly<Record<NamedAnswerType, AnswerTypeInfo>> = {
    "select:single": multipleChoice(null),
    "select:multiple": multipleChoice("Choose all that apply"),
    "number:integer": { kind: "integer", name: "Integer", note: null, hint: null },
    "number:rational": EXACT,
    "number:real": numerical("A fraction or a decimal"),
    // the problem itself says how near an estimate has to be
    "number:estimate": numerical(null),
    "expression:scalar": EXACT,
    "expression:tuple": numerical("In order, like 1, 2"),
    "expression:set": numerical("All of them, like 1, 2, 3"),
    "text:exact": SHORT_ANSWER,
    "text:free": SHORT_ANSWER,
    proof: { kind: "proof", name: "Proof", note: null, hint: null },
};

/**
 * What a problem asks for: a proof where full credit needs a written argument, whatever the type of its answer. This is
 * the type to name; the stored one still says whether there is an answer to compare with.
 */
export const askedType = (stored: StoredAnswerType | null, requiresProof: boolean | null): StoredAnswerType | null => (requiresProof ? "proof" : stored);

const NAMED = Object.keys(ANSWER_TYPES) as NamedAnswerType[];

/** The names a filter offers, in their order, each with the types it stands for. To search by them: `asksFor`. */
export const ANSWER_KINDS: readonly { kind: AnswerKind; name: string; stored: readonly NamedAnswerType[] }[] = [
    ...new Map(NAMED.map((type) => [ANSWER_TYPES[type].kind, ANSWER_TYPES[type].name])),
].map(([kind, name]) => ({ kind, name, stored: NAMED.filter((type) => ANSWER_TYPES[type].kind === kind) }));

/** Null for a problem that gets no name: its type is not known, or its parts have one each. */
export function answerTypeOf(stored: string | null): AnswerTypeInfo | null {
    if (stored === null || stored === "parts") return null;
    if (!Object.hasOwn(ANSWER_TYPES, stored)) throw new Error(`${stored} is no answer type`);
    return ANSWER_TYPES[stored as NamedAnswerType];
}

/** What stands below the heading "Answer": "Multiple choice · Choose all that apply". */
export const answerLine = ({ name, note }: AnswerTypeInfo): string => (note === null ? name : `${name} · ${note}`);

/** What a search for these kinds looks for: problems that require a proof, and types of those that do not. */
export const asksFor = (kinds: readonly AnswerKind[]): { proof: boolean; types: NamedAnswerType[] } => ({
    proof: kinds.includes("proof"),
    types: NAMED.filter((type) => type !== "proof" && kinds.includes(ANSWER_TYPES[type].kind)),
});
