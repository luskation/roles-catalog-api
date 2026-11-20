import { Injectable } from '@nestjs/common';
import { type Location, LocationNotFoundError } from '../domain/location';
import { LocationRepository } from './location.repository';

@Injectable()
export class GetLocation {
  constructor(private readonly locations: LocationRepository) {}

  // Transforma "não achou" em erro de domínio, o mesmo que a edição, a exclusão e a previsão vão lançar.
  async execute(id: string): Promise<Location> {
    const location = await this.locations.findById(id);

    if (location === null) {
      throw new LocationNotFoundError(id);
    }

    return location;
  }
}
