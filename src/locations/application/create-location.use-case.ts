import { Inject, Injectable } from '@nestjs/common';
import { KeyedLock } from '../../shared/concurrency/keyed-lock';
import { Clock } from '../../shared/domain/clock';
import { DuplicateLocationError, findDuplicate } from '../domain/duplicate-detection';
import { type CreateLocationProps, Location } from '../domain/location';
import { LocationRepository } from './location.repository';

// Token de DI do raio de duplicidade (DUPLICATE_RADIUS_METERS), em metros.
export const DUPLICATE_RADIUS_METERS = Symbol('DUPLICATE_RADIUS_METERS');

@Injectable()
export class CreateLocation {
  constructor(
    private readonly locations: LocationRepository,
    private readonly clock: Clock,
    private readonly lock: KeyedLock,
    @Inject(DUPLICATE_RADIUS_METERS) private readonly radiusMeters: number,
  ) {}

  async execute(input: CreateLocationProps): Promise<Location> {
    const location = Location.create(input, this.clock.now());

    // Verificar e salvar dentro da mesma trava da categoria: sem ela, dois cadastros iguais ao
    // mesmo tempo passariam os dois pela checagem antes de qualquer um ser salvo.
    // Fail closed: se a busca de candidatos falhar, o erro sobe e nada é salvo.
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

      await this.locations.insert(location);
    });

    return location;
  }
}
