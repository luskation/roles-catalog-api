import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { CATEGORIES, ENVIRONMENTS } from '../domain/category';
import type { Location } from '../domain/location';

//  _id, GeoJSON e version nunca saem daqui.
export const locationResponseSchema = z.object({
  id: z.uuid().meta({ example: '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f' }),
  name: z.string().meta({ example: 'Parque Ibirapuera' }),
  description: z
    .string()
    .meta({ example: 'Maior parque urbano de São Paulo, com lagos, museus e ciclovia.' }),
  category: z.enum(CATEGORIES),
  environment: z.enum(ENVIRONMENTS),
  coordinates: z.object({
    lat: z.number().meta({ example: -23.5874 }),
    lon: z.number().meta({ example: -46.6576 }),
  }),
  createdAt: z.iso.datetime().meta({ example: '2026-11-19T15:00:00.000Z' }),
  updatedAt: z.iso.datetime().meta({ example: '2026-11-19T15:00:00.000Z' }),
  lastEditedAt: z.iso
    .datetime()
    .nullable()
    .meta({ description: 'Last client edit; null until the first one.', example: null }),
});

export type LocationResponse = z.infer<typeof locationResponseSchema>;

export class LocationResponseDto extends createZodDto(locationResponseSchema) {}

export function toLocationResponse(location: Location): LocationResponse {
  return {
    id: location.id,
    name: location.name.value,
    description: location.description,
    category: location.category,
    environment: location.environment,
    coordinates: { lat: location.coordinates.lat, lon: location.coordinates.lon },
    createdAt: location.createdAt.toISOString(),
    updatedAt: location.updatedAt.toISOString(),
    lastEditedAt: location.lastEditedAt?.toISOString() ?? null,
  };
}
