/** What the page of a problem keeps back of its places until its topics are asked for. Pure. */
import { tellsSubject } from './telling-label.ts';
import type { Appearance, ProblemDetail } from './vodb-model.ts';

const tells = ({ contest, competition, label, printedLabel }: Appearance): boolean =>
	tellsSubject(contest?.name ?? competition.shortName, label ?? printedLabel);

/**
 * The places whose number tells the subject of the problem. None where the title has such a number: whoever
 * opened "IMO Shortlist 2019 C5" knows it.
 */
export const tellingPlaces = ({
	appearance,
	appearances
}: Pick<ProblemDetail, 'appearance' | 'appearances'>): Appearance[] =>
	tells(appearance) ? [] : appearances.filter(tells);
