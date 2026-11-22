import type { Forecast } from '../domain/forecast';

// Cache da previsão por chave de coordenada (gridKey). Quem implementa decide quando a entrada vence.
export abstract class ForecastCache {
  // Null quando não há entrada ou ela já venceu.
  abstract get(key: string): Promise<Forecast | null>;

  abstract set(key: string, forecast: Forecast): Promise<void>;
}
