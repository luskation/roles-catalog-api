import { z } from 'zod';
import { characterCount } from '../domain/character-count';

export function text(min: number, max: number): z.ZodString {
  return z
    .string()
    .superRefine((value, ctx) => {
      const length = characterCount(value.trim());
      const common = { origin: 'string', inclusive: true, input: value } as const;

      if (length < min) {
        ctx.addIssue({
          ...common,
          code: 'too_small',
          minimum: min,
        });
      } else if (length > max) {
        ctx.addIssue({
          ...common,
          code: 'too_big',
          maximum: max,
        });
      }
    })
    .meta({ minLength: min, maxLength: max });
}
