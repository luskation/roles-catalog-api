import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { CATEGORIES, ENVIRONMENTS } from '../domain/category';
import { DESCRIPTION_MAX_LENGTH, DESCRIPTION_MIN_LENGTH } from '../domain/location';
import { LOCATION_NAME_MAX_LENGTH, LOCATION_NAME_MIN_LENGTH } from '../domain/location-name';
import { text } from './text.schema';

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
