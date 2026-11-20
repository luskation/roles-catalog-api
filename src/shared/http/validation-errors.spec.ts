import { z } from 'zod';
import type { ValidationErrorItem } from './problem-details';
import { toValidationErrors, type ValidationSource } from './validation-errors';

function errorsOf(
  source: ValidationSource,
  schema: z.ZodType,
  value: unknown,
): ValidationErrorItem[] {
  const result = schema.safeParse(value, { reportInput: true });
  if (result.success) throw new Error('expected the value to be invalid');
  return toValidationErrors(source, schema, result.error.issues);
}

describe('toValidationErrors', () => {
  const body = z.object({ name: z.string().min(3), tags: z.array(z.string().max(5)) }).strict();

  it('locates body issues with a JSON pointer, a stable message and the bounds', () => {
    expect(errorsOf('body', body, { name: 'ab', tags: ['toolong'] })).toEqual([
      { pointer: '/name', detail: 'must be at least 3 characters', min: 3 },
      { pointer: '/tags/0', detail: 'must be at most 5 characters', max: 5 },
    ]);
  });

  it('reports each unknown key separately', () => {
    expect(errorsOf('body', body, { name: 'abc', tags: [], role: 'admin', $gt: 1 })).toEqual([
      { pointer: '/role', detail: 'Unknown field.' },
      { pointer: '/$gt', detail: 'Unknown field.' },
    ]);
  });

  it('never forwards the message written by Zod', () => {
    const errors = errorsOf('body', body, {});

    expect(errors).toEqual([
      { pointer: '/name', detail: 'is required' },
      { pointer: '/tags', detail: 'is required' },
    ]);
  });

  it('escapes "~" and "/" in pointer segments (RFC 6901)', () => {
    const schema = z.object({ 'a/b~c': z.string() });

    expect(errorsOf('body', schema, {})).toEqual([{ pointer: '/a~1b~0c', detail: 'is required' }]);
  });

  it('uses an empty pointer for an invalid root document', () => {
    expect(errorsOf('body', body, 'not an object')).toEqual([
      { pointer: '', detail: 'must be an object' },
    ]);
  });

  it.each(['query', 'param'] as const)('names the %s parameter instead of a pointer', (source) => {
    const schema = z.object({ limit: z.coerce.number().min(1).max(100) });

    expect(errorsOf(source, schema, { limit: '500' })).toEqual([
      { parameter: 'limit', detail: 'must be between 1 and 100', max: 100 },
    ]);
  });
});
