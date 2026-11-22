import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import type { LocationForecast } from '../application/get-location-forecast.use-case';

export const forecastResponseSchema = z.object({
  locationId: z.uuid().meta({ example: '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f' }),
  timezone: z.string().meta({
    description: 'IANA time zone of the location; dates and times below are local to it.',
    example: 'America/Sao_Paulo',
  }),
  utcOffsetSeconds: z.int().meta({ example: -10800 }),
  days: z
    .array(
      z.object({
        date: z.iso.date().meta({ example: '2026-11-22' }),
        temperatureMaxC: z.number().nullable().meta({ example: 28.4 }),
        temperatureMinC: z.number().nullable().meta({ example: 18.2 }),
        precipitationMm: z.number().nullable().meta({ description: 'Daily sum.', example: 0 }),
        sunrise: z
          .string()
          .nullable()
          .meta({ description: 'Local time, without offset.', example: '2026-11-22T05:14' }),
        sunset: z
          .string()
          .nullable()
          .meta({ description: 'Local time, without offset.', example: '2026-11-22T18:38' }),
      }),
    )
    .meta({
      description: 'Next 7 days, starting today. A value is null when the provider has none.',
    }),
  attribution: z
    .object({
      provider: z.string().meta({ example: 'Open-Meteo' }),
      url: z.url().meta({ example: 'https://open-meteo.com/' }),
      license: z.string().meta({ example: 'CC BY 4.0' }),
      licenseUrl: z.url().meta({ example: 'https://creativecommons.org/licenses/by/4.0/' }),
    })
    .meta({ description: 'Required by the data license; keep it when showing the forecast.' }),
});

export type ForecastResponse = z.infer<typeof forecastResponseSchema>;

export class ForecastResponseDto extends createZodDto(forecastResponseSchema) {}

export function toForecastResponse({ locationId, forecast }: LocationForecast): ForecastResponse {
  return {
    locationId,
    timezone: forecast.timezone,
    utcOffsetSeconds: forecast.utcOffsetSeconds,
    days: forecast.days.map((day) => ({ ...day })),
    attribution: { ...forecast.attribution },
  };
}
