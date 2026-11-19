import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { CATEGORIES, ENVIRONMENTS } from '../domain/category';
import { characterCount } from '../domain/character-count';
import { DESCRIPTION_MAX_LENGTH, DESCRIPTION_MIN_LENGTH } from '../domain/location';
import { LOCATION_NAME_MAX_LENGTH, LOCATION_NAME_MIN_LENGTH } from '../domain/location-name';

// Conta o tamanho como o domínio (grafemas, depois do trim). O .min()/.max() do Zod conta
// unidades UTF-16 e recusaria com 400 um nome com emojis que o domínio aceita.
function text(min: number, max: number): z.ZodString {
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
          message: `must have at least ${String(min)} characters`,
        });
      } else if (length > max) {
        ctx.addIssue({
          ...common,
          code: 'too_big',
          maximum: max,
          message: `must have at most ${String(max)} characters`,
        });
      }
    })
    .meta({ minLength: min, maxLength: max });
}

export const createLocationSchema = z
  .object({
    name: text(LOCATION_NAME_MIN_LENGTH, LOCATION_NAME_MAX_LENGTH).meta({
      description: 'Trimmed, with repeated spaces collapsed.',
      example: 'Parque Ibirapuera',
    }),
    description: text(DESCRIPTION_MIN_LENGTH, DESCRIPTION_MAX_LENGTH).meta({
      example: 'Maior parque urbano de São Paulo, com lagos, museus e ciclovia.',
    }),
    category: z.enum(CATEGORIES).meta({ example: 'park' }),
    environment: z
      .enum(ENVIRONMENTS)
      .meta({ description: 'Must be allowed for the category.', example: 'urban' }),
    coordinates: z
      .object({
        lat: z.number().min(-90).max(90).meta({ example: -23.5874 }),
        lon: z.number().min(-180).max(180).meta({ example: -46.6576 }),
      })
      .strict(),
  })
  // .strict() recusa campos desconhecidos: bloqueia mass assignment (ex.: id, version).
  .strict();

export class CreateLocationDto extends createZodDto(createLocationSchema) {}
