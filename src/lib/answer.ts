/** Answers the server has sent because the reader asked for them: their math is typeset. */
export interface RevealedAnswer {
	acceptedHtml: string[];
	note: string | null;
}

/** An answer in the key of a list: "7" and "B". */
export interface KeyLine {
	name: string;
	html: string;
}
