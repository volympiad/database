/** The answers of a whole list, for whoever has asked to see them. */
import type { KeyLine } from '../answer.ts';
import type { StoredAnswerType } from '../catalogue/answer-types.ts';
import type { Id } from '../vodb-model.ts';
import { answerHtml } from './answer-html.ts';
import { revealAnswer } from './vodb.ts';

interface Asked {
	/** What the list calls the problem: its number. */
	name: string;
	problem: { id: Id; answerType: StoredAnswerType | null };
}

/** One line for each problem with an answer. A proof has none, and nothing is said of it. */
export async function answerKey(asked: Asked[]): Promise<KeyLine[]> {
	const lines = await Promise.all(
		asked.map(async ({ name, problem }) => {
			const answer = problem.answerType === 'proof' ? null : await revealAnswer(problem.id);
			return answer ? [{ name, html: answer.accepted.map(answerHtml).join(' or ') }] : [];
		})
	);
	return lines.flat();
}
