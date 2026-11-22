import {
  type LocationFilter,
  type LocationPage,
  LocationRepository,
  type PageRequest,
} from '../../src/locations/application/location.repository';
import type { Category } from '../../src/locations/domain/category';
import type { Coordinates } from '../../src/locations/domain/coordinates';
import type { Location } from '../../src/locations/domain/location';

// Repositório em memória para testes de use case. Segue o contrato do port, inclusive a ordem fixa (createdAt desc, depois id desc), para os testes não dependerem do Mongo.
export class InMemoryLocationRepository extends LocationRepository {
  readonly saved: Location[] = [];

  insert(location: Location): Promise<void> {
    this.saved.push(location);
    return Promise.resolve();
  }

  update(location: Location, expectedVersion: number): Promise<boolean> {
    const index = this.saved.findIndex(
      (saved) => saved.id === location.id && saved.version === expectedVersion,
    );
    if (index === -1) return Promise.resolve(false);

    this.saved[index] = location;
    return Promise.resolve(true);
  }

  delete(id: string, expectedVersion: number): Promise<boolean> {
    const index = this.saved.findIndex(
      (saved) => saved.id === id && saved.version === expectedVersion,
    );
    if (index === -1) return Promise.resolve(false);

    this.saved.splice(index, 1);
    return Promise.resolve(true);
  }

  findById(id: string): Promise<Location | null> {
    return Promise.resolve(this.saved.find((location) => location.id === id) ?? null);
  }

  findPage(filter: LocationFilter, { page, limit }: PageRequest): Promise<LocationPage> {
    const matching = this.saved
      .filter(
        (location) =>
          (filter.category === undefined || location.category === filter.category) &&
          (filter.environment === undefined || location.environment === filter.environment) &&
          (filter.nameContains === undefined ||
            location.name.normalized().includes(filter.nameContains)),
      )
      .sort(
        (a, b) =>
          b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),
      );

    const start = (page - 1) * limit;
    return Promise.resolve({ items: matching.slice(start, start + limit), total: matching.length });
  }

  findNearby(
    category: Category,
    coordinates: Coordinates,
    radiusMeters: number,
  ): Promise<Location[]> {
    return Promise.resolve(
      this.saved.filter(
        (location) =>
          location.category === category &&
          location.coordinates.distanceTo(coordinates) <= radiusMeters + 1,
      ),
    );
  }
}
