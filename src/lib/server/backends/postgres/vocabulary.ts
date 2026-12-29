/** What the schema's enums mean on the site. Pure. */
import { ANSWER_TYPES, type StoredAnswerType } from '../../../catalogue/answer-types.ts';
import { oneOf } from './row.ts';

/** `vodb.answer_type`. */
export const storedAnswerType = oneOf(
	...(Object.keys(ANSWER_TYPES) as StoredAnswerType[]),
	'parts'
);
