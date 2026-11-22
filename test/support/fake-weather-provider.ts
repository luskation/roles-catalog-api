import { WeatherProvider } from '../../src/weather/application/weather-provider';
import type { Forecast, GeoPoint } from '../../src/weather/domain/forecast';

export const SAMPLE_FORECAST: Forecast = {
  timezone: 'America/Sao_Paulo',
  utcOffsetSeconds: -10800,
  days: Array.from({ length: 7 }, (_, i) => {
    const date = `2026-11-${String(22 + i)}`;
    return {
      date,
      temperatureMaxC: 28.4,
      temperatureMinC: 18.2,
      precipitationMm: i === 1 ? 12.6 : 0,
      sunrise: `${date}T05:14`,
      sunset: `${date}T18:38`,
    };
  }),
  attribution: {
    provider: 'Open-Meteo',
    url: 'https://open-meteo.com/',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
};

// Provedor controlado pelo teste: guarda as coordenadas pedidas e responde a previsão fixa ou o erro configurado.
export class FakeWeatherProvider extends WeatherProvider {
  readonly requested: GeoPoint[] = [];
  forecast: Forecast = SAMPLE_FORECAST;
  private failure: Error | null = null;

  failWith(error: Error | null): void {
    this.failure = error;
  }

  dailyForecast(point: GeoPoint): Promise<Forecast> {
    this.requested.push({ lat: point.lat, lon: point.lon });

    return this.failure === null ? Promise.resolve(this.forecast) : Promise.reject(this.failure);
  }
}
