import { Injectable } from '@nestjs/common';
import { Clock } from '../../shared/domain/clock';
import { type CreateLocationProps, Location } from '../domain/location';
import { DuplicateGuard } from './duplicate-guard';
import { LocationRepository } from './location.repository';

@Injectable()
export class CreateLocation {
  constructor(
    private readonly locations: LocationRepository,
    private readonly clock: Clock,
    private readonly duplicates: DuplicateGuard,
  ) {}

  async execute(input: CreateLocationProps): Promise<Location> {
    const location = Location.create(input, this.clock.now());

    await this.duplicates.saveUnlessDuplicate(location, () => this.locations.insert(location));

    return location;
  }
}
