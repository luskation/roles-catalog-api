import { z } from 'zod';
import { describeIssue, NON_EMPTY_RULE } from './validation-messages';

// Mesmo parse do ZodValidationPipe: com reportInput, um campo ausente chega com input undefined.
function messageFor(schema: z.ZodType, value: unknown): string {
  const result = schema.safeParse(value, { reportInput: true });
  if (result.success) throw new Error('expected the value to be invalid');

  const [issue] = result.error.issues;
  if (!issue) throw new Error('expected one issue');
  return describeIssue(issue, schema);
}

const field = (schema: z.ZodType): z.ZodObject => z.object({ field: schema }).strict();

describe('describeIssue', () => {
  describe('missing field', () => {
    it.each([
      ['string', z.string()],
      ['number', z.number()],
      ['enum', z.enum(['trail', 'park'])],
      ['object', z.object({ lat: z.number() })],
    ])('reports a missing %s as required', (_type, schema) => {
      expect(messageFor(field(schema), {})).toBe('is required');
    });

    it('treats null as a wrong type, not as missing', () => {
      expect(messageFor(field(z.string()), { field: null })).toBe('must be a string');
    });
  });

  describe('wrong type', () => {
    it.each([
      [z.string(), 1, 'must be a string'],
      [z.number(), 'x', 'must be a number'],
      [z.boolean(), 'yes', 'must be a boolean'],
      [z.object({ lat: z.number() }), 'x', 'must be an object'],
      [z.array(z.string()), 'x', 'must be an array'],
      [z.int(), 1.5, 'must be an integer'],
    ])('describes %#', (schema, value, message) => {
      expect(messageFor(field(schema), { field: value })).toBe(message);
    });

    it('describes an invalid root document', () => {
      expect(messageFor(field(z.string()), 'not an object')).toBe('must be an object');
    });
  });

  describe('invalid enum value', () => {
    it('lists the allowed values', () => {
      expect(messageFor(field(z.enum(['trail', 'park'])), { field: 'volcano' })).toBe(
        'must be one of: trail, park',
      );
    });
  });

  describe('number out of range', () => {
    const lat = field(z.number().min(-90).max(90));

    it.each([-123, 91])('gives both bounds when the schema has them (%d)', (value) => {
      expect(messageFor(lat, { field: value })).toBe('must be between -90 and 90');
    });

    it('gives the lower bound alone when there is no upper one', () => {
      expect(messageFor(field(z.number().min(0)), { field: -1 })).toBe('must be >= 0');
    });

    it('gives the upper bound alone when there is no lower one', () => {
      expect(messageFor(field(z.number().max(10)), { field: 11 })).toBe('must be <= 10');
    });

    it('ignores the implicit safe-integer range of an integer', () => {
      expect(messageFor(field(z.number().int().max(5)), { field: 9 })).toBe('must be <= 5');
    });

    it('describes an exclusive bound', () => {
      expect(messageFor(field(z.number().positive()), { field: 0 })).toBe('must be > 0');
    });

    it('finds the bounds of a coerced query parameter', () => {
      const query = z.object({ limit: z.coerce.number().int().min(1).max(100) });

      expect(messageFor(query, { limit: '500' })).toBe('must be between 1 and 100');
    });
  });

  describe('string length', () => {
    it('gives both bounds when the schema has them', () => {
      expect(messageFor(field(z.string().min(3).max(100)), { field: 'ab' })).toBe(
        'must be between 3 and 100 characters',
      );
    });

    it('reads the bounds declared in the metadata by a custom length check', () => {
      // Mesmo formato do text() dos DTOs: conta grafemas no superRefine e declara os limites na meta.
      const graphemes = z
        .string()
        .superRefine((value, ctx) => {
          if (value.length < 3) {
            ctx.addIssue({ code: 'too_small', origin: 'string', minimum: 3, input: value });
          }
        })
        .meta({ minLength: 3, maxLength: 100 });

      expect(messageFor(field(graphemes), { field: 'ab' })).toBe(
        'must be between 3 and 100 characters',
      );
    });

    it('gives the bound alone when there is only one', () => {
      expect(messageFor(field(z.string().max(5)), { field: 'toolong' })).toBe(
        'must be at most 5 characters',
      );
      expect(messageFor(field(z.string().min(3)), { field: 'ab' })).toBe(
        'must be at least 3 characters',
      );
    });

    it('describes an exact length', () => {
      expect(messageFor(field(z.string().length(5)), { field: 'abc' })).toBe(
        'must be exactly 5 characters',
      );
    });

    it('uses the singular for a bound of one', () => {
      expect(messageFor(field(z.string().min(1)), { field: '' })).toBe(
        'must be at least 1 character',
      );
    });

    it('finds the bounds of an element inside a nullable array', () => {
      const schema = z.object({ tags: z.array(z.string().max(5)).nullable() });

      expect(messageFor(schema, { tags: ['toolong'] })).toBe('must be at most 5 characters');
    });
  });

  describe('array size', () => {
    it('counts items', () => {
      expect(messageFor(field(z.array(z.string()).min(1).max(3)), { field: [] })).toBe(
        'must have between 1 and 3 items',
      );
    });
  });

  describe('invalid format', () => {
    it.each([
      [z.uuid(), 'must be a valid UUID'],
      [z.email(), 'must be a valid email address'],
      [z.url(), 'must be a valid URL'],
      [z.iso.datetime(), 'must be a valid date-time'],
    ])('names the format %#', (schema, message) => {
      expect(messageFor(field(schema), { field: 'nope' })).toBe(message);
    });

    it('does not expose a regex pattern', () => {
      expect(messageFor(field(z.string().regex(/^[a-z]+$/)), { field: 'ABC' })).toBe('is invalid');
    });
  });

  describe('unknown field', () => {
    it('keeps the existing message', () => {
      expect(messageFor(field(z.string()), { field: 'ok', role: 'admin' })).toBe('Unknown field.');
    });
  });

  describe('non-empty object', () => {
    const nonEmpty = z
      .object({ name: z.string().optional() })
      .strict()
      .superRefine((value, ctx) => {
        if (Object.keys(value).length === 0) {
          ctx.addIssue({ code: 'custom', params: { rule: NON_EMPTY_RULE }, input: value });
        }
      });

    it('reports an object without fields with a stable message', () => {
      expect(messageFor(nonEmpty, {})).toBe('must contain at least one field');
    });

    it('ignores the rule name of other custom issues', () => {
      const other = z.string().superRefine((value, ctx) => {
        ctx.addIssue({ code: 'custom', params: { rule: 'something-else' }, input: value });
      });

      expect(messageFor(field(other), { field: 'x' })).toBe('is invalid');
    });
  });

  describe('any other code', () => {
    it.each([
      ['not_multiple_of', z.number().multipleOf(5), 7],
      ['custom', z.string().refine(() => false, 'internal detail that must not leak'), 'x'],
      ['invalid_union', z.union([z.string(), z.number()]), true],
    ])('falls back to a generic message for %s', (_code, schema, value) => {
      expect(messageFor(field(schema), { field: value })).toBe('is invalid');
    });
  });
});
