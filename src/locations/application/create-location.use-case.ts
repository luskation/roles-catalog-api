import { Injectable } from '@nestjs/common';
import { Clock } from '../../shared/domain/clock';
import { type CreateLocationProps, Location } from '../domain/location';
import { LocationRepository } from './location.repository';

@Injectable()
export class CreateLocation {
  constructor(
    private readonly locations: LocationRepository,
    private readonly clock: Clock,
  ) {}

  async execute(input: CreateLocationProps): Promise<Location> {
    const location = Location.create(input, this.clock.now());
    await this.locations.insert(location);
    return location;
  }
}
