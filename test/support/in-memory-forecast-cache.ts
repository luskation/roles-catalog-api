import type { Forecast } from '../../src/weather/domain/forecast';
import { ForecastCache } from '../../src/weather/infrastructure/forecast-cache';

// Cache em memória, sem validade: os testes do adapter só olham hit e miss.
export class InMemoryForecastCache extends ForecastCache {
  readonly entries = new Map<string, Forecast>();

  get(key: string): Promise<Forecast | null> {
    return Promise.resolve(this.entries.get(key) ?? null);
  }

  set(key: string, forecast: Forecast): Promise<void> {
    this.entries.set(key, forecast);
    return Promise.resolve();
  }
}
