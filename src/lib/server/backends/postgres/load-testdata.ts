/**
 * Writes the test data of the backend contract into an empty v2 database, the way an importer
 * does: rows go in as drafts, problems are published last, then the read model is refreshed.
 * Everything the schema derives (slugs, titles, the primary appearance) is left to the schema, so
 * the contract also checks that it derives what the fixture states.
 */
import type { Sql } from 'postgres';
import { type Answer, type Id, type LicenceLayer } from '../../../vodb-model.ts';
import type {
	FixtureAsset,
	FixtureContest,
	FixtureData,
	FixtureProblem
} from '../fixture-format.ts';

/** Content hashes only have to be well formed. */
const HASH = 'a'.repeat(64);

/** Inserts one row and returns its id. */
async function insert(sql: Sql, table: string, row: Record<string, unknown>): Promise<Id> {
	const [created] = await sql<{ id: Id }[]>`insert into ${sql(table)} ${sql(row)} returning id`;
	return created.id;
}

export async function loadTestData(sql: Sql, data: FixtureData): Promise<void> {
	const topicIds = await loadTopics(sql, data);
	const organisationIds = new Map<Id, Id>();
	for (const { id, slug, name, shortName, country, url } of data.organisations) {
		organisationIds.set(
			id,
			await insert(sql, 'vodb.organizations', {
				slug,
				title: name,
				common_title: shortName,
				country,
				url
			})
		);
	}
	const collectionIds = new Map<Id, Id>();
	for (const { id, slug, name, shortName, organisationId, aliases } of data.competitions) {
		const collectionId = await insert(sql, 'vodb.collections', {
			slug,
			title: name,
			common_title: shortName,
			year_first: data.contests.some(
				(contest) => contest.competitionId === id && contest.name.startsWith(`${contest.year} `)
			),
			kind: 'competition',
			organization_id: organisationId === null ? null : organisationIds.get(organisationId)!
		});
		collectionIds.set(id, collectionId);
		for (const alias of aliases) {
			await insert(sql, 'vodb.collection_aliases', { alias, collection_id: collectionId });
		}
	}
	const sourceIds = await loadContests(sql, data.contests, collectionIds);
	const origin = originLoader(sql);

	for (const problem of data.problems) {
		await loadProblem(sql, problem, data.assets, topicIds, origin);
		for (const place of data.appearances.filter((entry) => entry.problemId === problem.id)) {
			const { datasetId } = await origin(problem);
			const record = await importRecord(
				sql,
				datasetId,
				`appearance ${place.contestId ?? place.competitionId} ${place.label ?? problem.id}`
			);
			await insert(sql, 'vodb.appearances', {
				problem_id: problem.id,
				source_id: place.contestId === null ? null : sourceIds.get(place.contestId)!,
				collection_id: collectionIds.get(place.competitionId)!,
				// derived by a trigger; the column is NOT NULL
				common_title: 'derived',
				label: place.label,
				printed_label: place.printedLabel,
				ordinal: place.ordinal,
				origin: 'source',
				import_record_id: record
			});
			if (place.sourceUrl) await link(sql, problem.id, record, place.sourceUrl);
		}
	}
	for (const [slug, problemId] of Object.entries(data.aliases)) {
		await insert(sql, 'vodb.slug_redirects', { slug, problem_id: problemId });
	}
	const served = data.problems
		.filter((problem) => problem.provenance.displayPolicy !== 'hidden')
		.map((problem) => problem.id);
	await sql`update vodb.problems set status = 'published' where id = any(${served}::uuid[])`;
	await sql`select vodb.refresh_read_model()`;
}

async function loadTopics(sql: Sql, data: FixtureData): Promise<Map<string, Id>> {
	await sql`delete from vodb.topics where parent_id is not null`;
	await sql`delete from vodb.topics`;
	const ids = new Map<string, Id>();
	const byDepth = [...data.topics].sort((a, b) => a.slug.length - b.slug.length);
	for (const [index, { slug, name, parent }] of byDepth.entries()) {
		ids.set(
			slug,
			await insert(sql, 'vodb.topics', {
				segment: slug.split('/').at(-1),
				slug,
				title: name,
				ordinal: index + 1,
				parent_id: parent === null ? null : ids.get(parent)!
			})
		);
	}
	return ids;
}

/** An edition per competition and year, and a paper below it where the contest names one. */
async function loadContests(
	sql: Sql,
	contests: FixtureContest[],
	collectionIds: Map<Id, Id>
): Promise<Map<Id, Id>> {
	const ids = new Map<Id, Id>();
	const editions = new Map<string, Id>();
	for (const [index, contest] of contests.entries()) {
		const collectionId = collectionIds.get(contest.competitionId)!;
		const segmentOf = (name: string) => name.toLowerCase().replace(/\s+/g, '-');
		// an undated contest is an edition with a name
		const edition = contest.year === null ? contest.paper! : String(contest.year);
		const paper = contest.year === null ? null : contest.paper;
		const held = {
			held_on: contest.date,
			held_precision: contest.date && 'day',
			problem_count: contest.fullCount ?? null
		};
		const derived = { slug: 'derived', common_title: 'derived', origin: 'source' };
		const key = `${collectionId} ${edition}`;
		let editionId = editions.get(key);
		if (!editionId) {
			editionId = await insert(sql, 'vodb.sources', {
				...derived,
				...(paper === null ? held : {}),
				collection_id: collectionId,
				kind: 'edition',
				segment: segmentOf(edition),
				name: edition,
				year: contest.year,
				restarts_numbering: true
			});
			editions.set(key, editionId);
		}
		ids.set(
			contest.id,
			paper === null
				? editionId
				: await insert(sql, 'vodb.sources', {
						...derived,
						...held,
						collection_id: collectionId,
						parent_id: editionId,
						kind: 'paper',
						segment: segmentOf(paper),
						name: paper,
						ordinal: index + 1,
						restarts_numbering: true
					})
		);
	}
	return ids;
}

interface Origin {
	datasetId: Id;
	/** The rights record of each hand. */
	rights: { holder: Id; intermediary: Id | null; copy: Id };
}

/** The dataset and the rights records of a problem's provenance, one of each per distinct value. */
function originLoader(sql: Sql): (problem: FixtureProblem) => Promise<Origin> {
	const known = new Map<string, Id>();
	const once = async (key: string, create: () => Promise<Id>): Promise<Id> => {
		const id = known.get(key) ?? (await create());
		known.set(key, id);
		return id;
	};
	return async ({ provenance }) => {
		const { sourceName, rightsHolder, licences, attribution } = provenance;
		const display = provenance.displayPolicy === 'link_only' ? 'link_only' : 'full';
		const licenceOf = (layer: LicenceLayer) => {
			const licence = licences.find((entry) => entry.layer === layer);
			return { license: licence?.name ?? null, license_url: licence?.url ?? null };
		};
		const layerRights = (layer: LicenceLayer) =>
			once(`rights ${layer} ${JSON.stringify(licenceOf(layer))}`, () =>
				insert(sql, 'vodb.rights', {
					slug: `rights-${known.size}`,
					title: `Terms of the ${layer}`,
					display: 'full',
					is_certain: false,
					...licenceOf(layer)
				})
			);
		const copy = await layerRights('copy');
		const intermediary =
			licenceOf('intermediary').license === null ? null : await layerRights('intermediary');
		const datasetId = await once(`dataset ${sourceName}`, () =>
			insert(sql, 'vodb.datasets', {
				slug: `test-${known.size}`,
				title: sourceName,
				kind: 'archive',
				rights_id: copy
			})
		);
		const holderId =
			rightsHolder &&
			(await once(`holder ${rightsHolder}`, () =>
				insert(sql, 'vodb.organizations', {
					slug: `holder-${known.size}`,
					title: rightsHolder,
					common_title: rightsHolder
				})
			));
		const holder = await once(
			`rights ${JSON.stringify([rightsHolder, licenceOf('holder'), attribution, display])}`,
			() =>
				insert(sql, 'vodb.rights', {
					slug: `rights-${known.size}`,
					title: 'Terms of a holder',
					holder_id: holderId,
					display,
					attribution,
					is_certain: false,
					...licenceOf('holder')
				})
		);
		return { datasetId, rights: { holder, intermediary, copy } };
	};
}

const importRecord = (
	sql: Sql,
	datasetId: Id,
	externalId: string,
	fetchedAt: string | null = null
) =>
	insert(sql, 'vodb_private.import_records', {
		dataset_id: datasetId,
		external_id: externalId,
		content_hash: HASH,
		importer: 'contract tests',
		fetched_at: fetchedAt
	});

const link = (sql: Sql, problemId: Id, recordId: Id, url: string) =>
	insert(sql, 'vodb.links', {
		problem_id: problemId,
		kind: 'statement',
		url,
		import_record_id: recordId
	});

async function loadProblem(
	sql: Sql,
	problem: FixtureProblem,
	assets: FixtureAsset[],
	topicIds: Map<string, Id>,
	originOf: (problem: FixtureProblem) => Promise<Origin>
): Promise<void> {
	const { provenance } = problem;
	const origin = await originOf(problem);
	const record = await importRecord(
		sql,
		origin.datasetId,
		`problem ${problem.id}`,
		provenance.retrievedAt
	);
	await insert(sql, 'vodb.problems', {
		id: problem.id,
		answer_type: problem.answerType,
		answer_type_origin: 'source',
		requires_proof: problem.requiresProof,
		difficulty: problem.difficulty
	});
	if (provenance.sourceUrl) await link(sql, problem.id, record, provenance.sourceUrl);
	for (const topic of problem.topics) {
		await sql`insert into vodb.problem_topics ${sql({
			problem_id: problem.id,
			topic_id: topicIds.get(topic)!,
			import_record_id: record,
			origin: 'source',
			copy_rights_id: origin.rights.copy
		})}`;
	}
	for (const [index, statement] of problem.statements.entries()) {
		const statementId = await insert(sql, 'vodb.statements', {
			problem_id: problem.id,
			language: statement.language,
			text_kind: index === 0 ? 'original' : 'translation',
			origin: 'source',
			body: statement.source,
			status: 'current',
			rights_id: origin.rights.holder,
			via_rights_id: origin.rights.intermediary,
			copy_rights_id: origin.rights.copy,
			import_record_id: record
		});
		await sql`insert into vodb.statement_renders ${sql({
			statement_id: statementId,
			html: statement.html,
			input_sha256: HASH
		})}`;
		for (const [, key] of statement.html.matchAll(/data-asset="([^"]+)"/g)) {
			const size = assets.find(({ id }) => id === key)?.size;
			await insert(sql, 'vodb.figures', {
				problem_id: problem.id,
				key,
				role: 'statement',
				status: 'ok',
				code: 'draw((0,0)--(1,1));',
				code_language: 'asymptote',
				image_sha256: HASH,
				image_type: 'image/svg+xml',
				width: size?.width ?? null,
				height: size?.height ?? null,
				rights_id: origin.rights.holder,
				copy_rights_id: origin.rights.copy,
				import_record_id: record
			});
		}
	}
	if (problem.answer) await loadAnswer(sql, problem.id, problem.answer, record);
}

async function loadAnswer(sql: Sql, problemId: Id, answer: Answer, record: Id): Promise<void> {
	for (const [index, label] of (answer.choices ?? []).entries()) {
		await sql`insert into vodb.problem_options ${sql({ problem_id: problemId, label, ordinal: index + 1 })}`;
	}
	for (const [index, key] of answer.accepted.entries()) {
		// an integer goes in as a JSON number, whatever its size
		const value = answer.type === 'number:integer' ? key : JSON.stringify(key);
		await sql`
			insert into vodb_private.answers
				(problem_id, type, value, display, note, ordinal, rank, status, origin, import_record_id)
			values (${problemId}, ${answer.type}, ${value}::text::jsonb, ${key},
			        ${answer.note}, ${index + 1}, ${index + 1}, 'current', 'source', ${record})`;
	}
}
