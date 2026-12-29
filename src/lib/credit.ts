/**
 * The credit below a problem as a line with links: the name of the source and those of the licences
 * lead to them where they stand in it. Pure.
 */
import { licenceName, licenceOwner } from './labels.ts';
import type { Provenance } from './vodb-model.ts';

export interface CreditPart {
	text: string;
	href: string | null;
}

type Credited = Pick<Provenance, 'credit' | 'sourceName' | 'sourceHome' | 'licences'>;

/** The name of a source without what explains it: "HARP" of "HARP (Human Annotated ...)". */
export const shortName = (name: string): string => name.split(/[:(,]/)[0].trim();

const literal = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** An address in the wording of a rights holder. It ends before the mark that ends the sentence. */
const ADDRESS = String.raw`https?://[^\s,;]+[^\s,;.)]`;

/** The credits of a sheet, each said once: one that is part of another goes with that. */
export function distinctCredits(credits: (string | null)[]): string[] {
	const all = [...new Set(credits.filter((credit) => credit !== null))];
	return all.filter((credit) => !all.some((other) => other !== credit && other.includes(credit)));
}

export function creditParts({ credit, sourceName, sourceHome, licences }: Credited): CreditPart[] {
	const name = shortName(sourceName);
	const known = licences.map((licence) => ({ ...licence, name: licenceName(licence.name) }));
	const told = credit ?? '';
	const untold = known
		.filter((licence) => !told.includes(licence.name))
		.map((licence) => `${licence.name} (${licenceOwner(licence)})`);
	const line = [told, untold.length > 0 ? `License: ${untold.join(', ')}.` : '']
		.filter(Boolean)
		.join(' ');

	const addresses = new Map([
		[name, sourceHome],
		...known.map(({ name, url }) => [name, url] as const)
	]);
	const names = [...addresses.keys()].map(literal);
	return line
		.split(new RegExp(`(${[ADDRESS, ...names].join('|')})`))
		.filter(Boolean)
		.map((text) =>
			/^https?:/.test(text)
				? { text: new URL(text).hostname.replace(/^www\./, ''), href: text }
				: { text, href: addresses.get(text) ?? null }
		);
}
