import { z } from 'zod';
import { toValidationErrors } from './validation-errors';

function issuesOf(schema: z.ZodType, value: unknown): z.core.$ZodIssue[] {
  const result = schema.safeParse(value);
  if (result.success) throw new Error('expected the value to be invalid');
  return result.error.issues;
}

describe('toValidationErrors', () => {
  const body = z.object({ name: z.string().min(3), tags: z.array(z.string().max(5)) }).strict();

  it('locates body issues with a JSON pointer and keeps the bounds', () => {
    const errors = toValidationErrors('body', issuesOf(body, { name: 'ab', tags: ['toolong'] }));

    expect(errors).toEqual([
      expect.objectContaining({ pointer: '/name', min: 3 }),
      expect.objectContaining({ pointer: '/tags/0', max: 5 }),
    ]);
  });

  it('reports each unknown key separately', () => {
    const errors = toValidationErrors(
      'body',
      issuesOf(body, { name: 'abc', tags: [], role: 'admin', $gt: 1 }),
    );

    expect(errors).toEqual([
      { pointer: '/role', detail: 'Unknown field.' },
      { pointer: '/$gt', detail: 'Unknown field.' },
    ]);
  });

  it('escapes "~" and "/" in pointer segments (RFC 6901)', () => {
    const schema = z.object({ 'a/b~c': z.string() });

    expect(toValidationErrors('body', issuesOf(schema, {}))).toEqual([
      expect.objectContaining({ pointer: '/a~1b~0c' }),
    ]);
  });

  it('uses an empty pointer for an invalid root document', () => {
    expect(toValidationErrors('body', issuesOf(body, 'not an object'))).toEqual([
      expect.objectContaining({ pointer: '' }),
    ]);
  });

  it.each(['query', 'param'] as const)('names the %s parameter instead of a pointer', (source) => {
    const schema = z.object({ limit: z.coerce.number().max(100) });

    expect(toValidationErrors(source, issuesOf(schema, { limit: '500' }))).toEqual([
      { parameter: 'limit', detail: expect.any(String), max: 100 },
    ]);
  });
});
