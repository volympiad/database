/** The candidates for the problems of the day, see `../featured.ts`. */
import { MAIN_SUBJECTS } from '../../../subjects.ts';
import { SITE_LANGUAGE } from '../../../vodb-model.ts';
import { WELL_KNOWN_COMPETITIONS } from '../../../well-known.ts';
import { FEATURED_MAX_LENGTH, isInviting, readsWell, type FeaturedCandidate } from '../featured.ts';
import type { Sql } from './connection.ts';
import { flag, number, readRows, text } from './row.ts';

export async function loadFeaturedCandidates(sql: Sql): Promise<FeaturedCandidate[]> {
	const rows = await sql`
		select c.problem_id as id, k.slug_key as competition, subject.slug as subject, s.body,
		       c.difficulty::float8 as difficulty, c.requires_proof is true as is_proof
		from vodb.collections k
		join vodb.problem_cards c on c.collection_id = k.id
		join vodb.problem_texts t on t.problem_id = c.problem_id
		join vodb.statements s on s.id = t.statement_id
		join vodb.topics subject on subject.id = any(c.topic_ids) and subject.parent_id is null
		where k.slug_key = any(${WELL_KNOWN_COMPETITIONS}::text[])
		  and subject.slug = any(${MAIN_SUBJECTS}::text[])
		  -- of one subject only
		  and (select count(*) from vodb.topics other
		       where other.id = any(c.topic_ids) and other.parent_id is null) = 1
		  -- a problem is named by its citation, else by its code
		  and c.slug <> c.code
		  and c.difficulty is not null
		  -- the card can say how it is answered
		  and (c.requires_proof or c.answer_type is not null)
		  and (c.answer_type is null or c.answer_type::text not like 'select:%')
		  and t.is_displayable and t.is_usable and lower(t.language) = ${SITE_LANGUAGE}
		  and s.flags = '{}' and length(s.body) <= ${FEATURED_MAX_LENGTH}
		  and not exists (select from vodb.figures f where f.problem_id = c.problem_id)`;
	return readRows('candidates for the day', rows, {
		id: text,
		competition: text,
		subject: text,
		body: text,
		difficulty: number,
		is_proof: flag
	}).flatMap(({ body, difficulty, is_proof, ...candidate }) =>
		readsWell(body) ? { ...candidate, isInviting: isInviting(difficulty, is_proof) } : []
	);
}
