/** The list of sources of the site, summed up the same way by both backends. Pure. */
import type { SourceSummary } from '../../vodb-model.ts';
import { collator } from './browse-order.ts';

/** Each source once, by its name, with its licences and all of its problems, the largest first. */
export function sumSources(parts: SourceSummary[]): SourceSummary[] {
	const sources = new Map<string, SourceSummary>();
	for (const { name, url, licences, problems } of parts) {
		const source = sources.get(name) ?? { name, url, licences: [], problems: 0 };
		sources.set(name, source);
		source.problems += problems;
		for (const licence of licences) {
			if (source.licences.some((known) => known.name === licence.name)) continue;
			source.licences.push({ name: licence.name, url: licence.url });
		}
	}
	return [...sources.values()].sort(
		(a, b) => b.problems - a.problems || collator.compare(a.name, b.name)
	);
}
