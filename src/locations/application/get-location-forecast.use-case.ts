import { Injectable } from '@nestjs/common';
import { WeatherProvider } from '../../weather/application/weather-provider';
import type { Forecast } from '../../weather/domain/forecast';
import { LocationNotFoundError } from '../domain/location';
import { LocationRepository } from './location.repository';

export interface LocationForecast {
  locationId: string;
  forecast: Forecast;
}

@Injectable()
export class GetLocationForecast {
  constructor(
    private readonly locations: LocationRepository,
    private readonly weather: WeatherProvider,
  ) {}

  // Liga as duas pontas, a locations sabe onde fica o local, weather só recebe a coordenada.
  async execute(id: string): Promise<LocationForecast> {
    const location = await this.locations.findById(id);

    if (location === null) {
      throw new LocationNotFoundError(id);
    }

    const { lat, lon } = location.coordinates;
    const forecast = await this.weather.dailyForecast({ lat, lon });

    return { locationId: location.id, forecast };
  }
}
