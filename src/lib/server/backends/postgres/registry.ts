/**
 * Datasets and rights records: a few hundred rows that every credit line needs. Read them after the
 * rows that name them and do not keep them: a copy older than an import fails on its new records.
 */
import type { Id } from '../../../vodb-model.ts';
import type { Sql } from './connection.ts';
import type { Chain, Terms } from './credit.ts';
import { flag, nullable, readRows, text } from './row.ts';

/** A place that texts come from, with its address where it has one. */
export interface Source {
	name: string;
	url: string | null;
}

export interface Registry {
	/** The records with these ids. One id gives one object, whatever its layer. */
	chain(ids: Chain<Id>): Chain<Terms>;
	/**
	 * The place a dataset's texts come from. A `legacy` dataset is our own earlier copy, so the credit
	 * goes to what it was copied from.
	 */
	source(datasetId: Id): Source;
}

export async function loadRegistry(sql: Sql): Promise<Registry> {
	const [rightsRows, datasetRows] = await Promise.all([
		sql`
			select r.id, o.title as holder, r.attribution, r.license, r.license_url::text as license_url,
			       r.class is not distinct from 'attribute' as asks_for_credit
			from vodb.rights r left join vodb.organizations o on o.id = r.holder_id`,
		sql`select id, title, url::text as url, kind::text as kind, upstream_id from vodb.datasets`
	]);
	const terms = new Map(
		readRows('rights', rightsRows, {
			id: text,
			holder: nullable(text),
			attribution: nullable(text),
			license: nullable(text),
			license_url: nullable(text),
			asks_for_credit: flag
		}).map(({ id, license_url, asks_for_credit, ...row }) => [
			id,
			{ ...row, licenseUrl: license_url, asksForCredit: asks_for_credit }
		])
	);
	const datasets = new Map(
		readRows('datasets', datasetRows, {
			id: text,
			title: text,
			url: nullable(text),
			kind: text,
			upstream_id: nullable(text)
		}).map((row) => [row.id, row])
	);

	function find<T>(index: Map<Id, T>, id: Id, what: string): T {
		const row = index.get(id);
		if (!row) throw new Error(`The registry holds no ${what} ${id}.`);
		return row;
	}

	const termsOf = (id: Id | null) => (id === null ? null : find(terms, id, 'rights record'));

	return {
		chain: ({ holder, intermediary, copy }) => ({
			holder: termsOf(holder),
			intermediary: termsOf(intermediary),
			copy: termsOf(copy)
		}),
		source(datasetId) {
			let dataset = find(datasets, datasetId, 'dataset');
			// a chain longer than the table is a loop
			for (let steps = 0; steps < datasets.size; steps++) {
				if (dataset.kind !== 'legacy' || dataset.upstream_id === null) {
					return { name: dataset.title, url: dataset.url };
				}
				dataset = find(datasets, dataset.upstream_id, 'dataset');
			}
			throw new Error(`Dataset ${datasetId} is its own upstream.`);
		}
	};
}
