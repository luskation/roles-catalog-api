import type { Forecast, GeoPoint } from '../domain/forecast';

// Port da previsão do tempo. É abstract class (e não interface) porque serve de token de DI no Nest.
export abstract class WeatherProvider {
  // Previsão diária dos próximos dias para o ponto. Falhas do provedor saem como erros de weather-errors.
  abstract dailyForecast(point: GeoPoint): Promise<Forecast>;
}
