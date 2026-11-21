import { Inject, Injectable } from '@nestjs/common';
import { KeyedLock } from '../../shared/concurrency/keyed-lock';
import { DuplicateLocationError, findDuplicate } from '../domain/duplicate-detection';
import type { Location } from '../domain/location';
import { LocationRepository } from './location.repository';

// Token de DI do raio de duplicidade (DUPLICATE_RADIUS_METERS), em metros.
export const DUPLICATE_RADIUS_METERS = Symbol('DUPLICATE_RADIUS_METERS');

// Checagem de duplicidade (RN-03) compartilhada pelo cadastro e pela edição.
@Injectable()
export class DuplicateGuard {
  constructor(
    private readonly locations: LocationRepository,
    private readonly lock: KeyedLock,
    @Inject(DUPLICATE_RADIUS_METERS) private readonly radiusMeters: number,
  ) {}

  async saveUnlessDuplicate(location: Location, save: () => Promise<void>): Promise<void> {
    await this.lock.run(location.category, async () => {
      const nearby = await this.locations.findNearby(
        location.category,
        location.coordinates,
        this.radiusMeters,
      );
      const duplicate = findDuplicate(location, nearby, this.radiusMeters);

      if (duplicate !== null) {
        throw new DuplicateLocationError(duplicate.location.id, duplicate.distanceMeters);
      }

      await save();
    });
  }
}
