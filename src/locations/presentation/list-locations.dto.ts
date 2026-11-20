import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  SEARCH_MAX_LENGTH,
} from '../application/list-locations.use-case';
import { CATEGORIES, ENVIRONMENTS } from '../domain/category';
import { text } from './text.schema';

export const listLocationsQuerySchema = z
  .object({
    page: z.coerce
      .number()
      .int()
      .min(1)
      .default(1)
      .meta({ description: 'Page number, starting at 1.', example: 1 }),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(MAX_PAGE_SIZE)
      .default(DEFAULT_PAGE_SIZE)
      .meta({ description: 'Items per page.', example: DEFAULT_PAGE_SIZE }),
    category: z.enum(CATEGORIES).optional().meta({ example: 'park' }),
    environment: z.enum(ENVIRONMENTS).optional().meta({ example: 'urban' }),
    q: text(1, SEARCH_MAX_LENGTH).optional().meta({
      description: 'Part of the name. Ignores case, accents and punctuation.',
      example: 'ibirapuera',
    }),
  })
  // .strict() recusa parâmetros desconhecidos, em vez de ignorar um filtro digitado errado.
  .strict();

export class ListLocationsQueryDto extends createZodDto(listLocationsQuerySchema) {}
