import { expect, it } from 'vitest';
import { storedAnswerType } from './vocabulary.ts';

it('reads the answer types of the schema and refuses any other', () => {
	expect(storedAnswerType('select:multiple')).toBe('select:multiple');
	expect(() => storedAnswerType('Integer')).toThrow(/one of/);
});
