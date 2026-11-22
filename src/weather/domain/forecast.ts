// O módulo weather não conhece locais: recebe só uma coordenada.
export interface GeoPoint {
  lat: number;
  lon: number;
}

// Valores podem faltar no provedor (ex.: sem nascer do sol no verão polar); nesse caso vêm null.
export interface DailyForecast {
  // Dia no fuso do local (YYYY-MM-DD).
  date: string;
  temperatureMaxC: number | null;
  temperatureMinC: number | null;
  precipitationMm: number | null;
  // Hora local do lugar, sem offset (YYYY-MM-DDTHH:mm); o offset está em Forecast.utcOffsetSeconds.
  sunrise: string | null;
  sunset: string | null;
}

export interface WeatherAttribution {
  provider: string;
  url: string;
  license: string;
  licenseUrl: string;
}

export interface Forecast {
  // Fuso do lugar (IANA), usado pelo provedor para montar os dias e as horas.
  timezone: string;
  utcOffsetSeconds: number;
  days: DailyForecast[];
  attribution: WeatherAttribution;
}

export const FORECAST_DAYS = 7;
