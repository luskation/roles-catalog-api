import type { Category, Environment } from '../domain/category';
import type { Coordinates } from '../domain/coordinates';
import type { Location } from '../domain/location';

export interface LocationFilter {
  category?: Category | undefined;
  environment?: Environment | undefined;
  // Trecho que o nome normalizado precisa conter. Já chega normalizado (normalizeName).
  nameContains?: string | undefined;
}

export interface PageRequest {
  // Começa em 1.
  page: number;
  limit: number;
}

export interface LocationPage {
  items: Location[];
  // Total que bate com o filtro, sem paginação.
  total: number;
}

// Port de persistência. É abstract class (e não interface) porque serve de token de DI no Nest.
export abstract class LocationRepository {
  abstract insert(location: Location): Promise<void>;

  abstract update(location: Location, expectedVersion: number): Promise<boolean>;

  // Exclusão física (RN-06). Como no update, só apaga se a versão ainda for a esperada.
  abstract delete(id: string, expectedVersion: number): Promise<boolean>;

  abstract findById(id: string): Promise<Location | null>;

  // Ordem fixa: createdAt desc e, no empate, id desc. Sem isso, locais criados no mesmo
  // instante poderiam trocar de página entre uma requisição e outra.
  abstract findPage(filter: LocationFilter, page: PageRequest): Promise<LocationPage>;

  abstract findNearby(
    category: Category,
    coordinates: Coordinates,
    radiusMeters: number,
  ): Promise<Location[]>;
}
