/** Where a problem of this site is at Judge. Pure. */
import { links } from './site.ts';
import type { ProblemSummary } from './vodb-model.ts';

/**
 * The page of the same problem. A problem is named after one of its papers; read in another one, that paper
 * goes along, so that Judge goes on in it.
 */
export function judgeHref({
	slug,
	appearance
}: Pick<ProblemSummary, 'slug' | 'appearance'>): string {
	const paper = appearance.slug === slug ? undefined : appearance.contest?.slug;
	const url = new URL(`/problems/${encodeURIComponent(slug)}`, links.judge);
	if (paper) url.searchParams.set('paper', paper);
	return url.href;
}
