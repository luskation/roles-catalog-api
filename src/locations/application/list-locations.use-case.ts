import { Injectable } from '@nestjs/common';
import type { Category, Environment } from '../domain/category';
import type { Location } from '../domain/location';
import { normalizeName } from '../domain/location-name';
import { LocationRepository } from './location.repository';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
export const SEARCH_MAX_LENGTH = 50;

export interface ListLocationsInput {
  page: number;
  limit: number;
  category?: Category | undefined;
  environment?: Environment | undefined;
  q?: string | undefined;
}

export interface LocationList {
  items: Location[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

@Injectable()
export class ListLocations {
  constructor(private readonly locations: LocationRepository) {}

  async execute({
    page,
    limit,
    category,
    environment,
    q,
  }: ListLocationsInput): Promise<LocationList> {
    const { items, total } = await this.locations.findPage(
      {
        category,
        environment,
        // Normaliza o termo como o nome é guardado, para "jaraguá" achar "Pico do Jaraguá".
        nameContains: q === undefined ? undefined : normalizeName(q),
      },
      { page, limit },
    );

    return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
  }
}
