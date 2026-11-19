import type { Location } from '../domain/location';

// Port de persistência. É abstract class (e não interface) porque serve de token de DI no Nest.
export abstract class LocationRepository {
  abstract insert(location: Location): Promise<void>;
}
