import { Inject, Injectable, Logger } from '@nestjs/common';
import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import { WeatherProvider } from '../application/weather-provider';
import { gridKey, snapToGrid } from '../domain/coordinate-grid';
import { FORECAST_DAYS, type Forecast, type GeoPoint } from '../domain/forecast';
import {
  WeatherProviderCircuitOpenError,
  WeatherProviderRateLimitedError,
  WeatherProviderTimeoutError,
  WeatherProviderUnavailableError,
} from '../domain/weather-errors';
import { CircuitBreaker, CircuitOpenError } from './circuit-breaker';
import { ForecastCache } from './forecast-cache';

export interface OpenMeteoOptions {
  baseUrl: string;
  // Limite de cada tentativa, não da chamada inteira.
  timeoutMs: number;
  // Espera antes de cada nova tentativa; o tamanho da lista é o número de retries.
  retryDelaysMs: readonly number[];
}

export const OPEN_METEO_OPTIONS = Symbol('OPEN_METEO_OPTIONS');

export const DEFAULT_TIMEOUT_MS = 3_000;
// 2 retries com backoff crescente: no pior caso, 3 tentativas de 3 s mais 1 s de espera.
export const DEFAULT_RETRY_DELAYS_MS = [250, 750] as const;

// Sem Retry-After utilizável no 429, o cliente espera um minuto.
const DEFAULT_RETRY_AFTER_SECONDS = 60;

const DAILY_FIELDS = [
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_sum',
  'sunrise',
  'sunset',
] as const;

// Exigida pela licença do Open-Meteo em toda resposta que usa os dados dele.
const ATTRIBUTION = {
  provider: 'Open-Meteo',
  url: 'https://open-meteo.com/',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
} as const;

// Sem .strict(): o Open-Meteo pode acrescentar campos sem que isso quebre a API.
const responseSchema = z.object({
  timezone: z.string(),
  utc_offset_seconds: z.number(),
  daily: z.object({
    time: z.array(z.string()),
    temperature_2m_max: z.array(z.number().nullable()),
    temperature_2m_min: z.array(z.number().nullable()),
    precipitation_sum: z.array(z.number().nullable()),
    sunrise: z.array(z.string().nullable()),
    sunset: z.array(z.string().nullable()),
  }),
});

type OpenMeteoResponse = z.infer<typeof responseSchema>;

// Resultado de uma tentativa que vale repetir (5xx ou erro de rede).
const RETRY = Symbol('retry');

// Só conta como provedor fora do ar o que um provedor saudável não faria: 5xx, erro de rede, corpo
// inválido e timeout. O 429 fica de fora porque o provedor está de pé, só pedindo para esperar, e
// já diz por quanto tempo no Retry-After.
function isOutage(error: unknown): boolean {
  return (
    error instanceof WeatherProviderUnavailableError || error instanceof WeatherProviderTimeoutError
  );
}

function isTimeout(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'TimeoutError';
}

// Retry-After vem em segundos ou como data HTTP.
function retryAfterSeconds(header: string | null): number {
  if (header === null) return DEFAULT_RETRY_AFTER_SECONDS;

  if (/^\d+$/.test(header.trim())) return Number(header.trim());

  const date = Date.parse(header);
  if (Number.isNaN(date)) return DEFAULT_RETRY_AFTER_SECONDS;

  return Math.max(1, Math.ceil((date - Date.now()) / 1000));
}

function toForecast({ timezone, utc_offset_seconds, daily }: OpenMeteoResponse): Forecast {
  return {
    timezone,
    utcOffsetSeconds: utc_offset_seconds,
    days: daily.time.map((date, i) => ({
      date,
      temperatureMaxC: daily.temperature_2m_max[i] ?? null,
      temperatureMinC: daily.temperature_2m_min[i] ?? null,
      precipitationMm: daily.precipitation_sum[i] ?? null,
      sunrise: daily.sunrise[i] ?? null,
      sunset: daily.sunset[i] ?? null,
    })),
    attribution: { ...ATTRIBUTION },
  };
}

@Injectable()
export class OpenMeteoWeatherProvider extends WeatherProvider {
  private readonly logger = new Logger(OpenMeteoWeatherProvider.name);

  constructor(
    private readonly cache: ForecastCache,
    @Inject(OPEN_METEO_OPTIONS) private readonly options: OpenMeteoOptions,
    private readonly circuit: CircuitBreaker,
  ) {
    super();
  }

  async dailyForecast(point: GeoPoint): Promise<Forecast> {
    const key = gridKey(point);

    const cached = await this.readCache(key);
    if (cached !== null) return cached;

    // Pede a coordenada já arredondada, para o que fica no cache ser a previsão da própria chave.
    const forecast = await this.fetchThroughCircuit(snapToGrid(point));
    await this.writeCache(key, forecast);

    return forecast;
  }

  // O circuito fica depois do cache: com ele aberto, quem tem previsão guardada continua recebendo.
  private async fetchThroughCircuit(point: GeoPoint): Promise<Forecast> {
    try {
      return await this.circuit.execute(() => this.fetchForecast(point), isOutage);
    } catch (error) {
      if (error instanceof CircuitOpenError) {
        throw new WeatherProviderCircuitOpenError(
          Math.max(1, Math.ceil(error.retryAfterMs / 1000)),
        );
      }
      throw error;
    }
  }

  private async fetchForecast(point: GeoPoint): Promise<Forecast> {
    const url = this.forecastUrl(point);

    for (let retry = 0; ; retry += 1) {
      const result = await this.attempt(url);
      if (result !== RETRY) return result;

      const wait = this.options.retryDelaysMs[retry];
      if (wait === undefined) {
        throw new WeatherProviderUnavailableError();
      }

      await sleep(wait);
    }
  }

  private async attempt(url: URL): Promise<Forecast | typeof RETRY> {
    let response: Response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(this.options.timeoutMs) });
    } catch (error) {
      // Timeout não é repetido: com 3 tentativas de 3 s o cliente esperaria quase 10 s.
      if (isTimeout(error)) throw new WeatherProviderTimeoutError();

      this.logger.warn(`Open-Meteo network error: ${String(error)}`);
      return RETRY;
    }

    // 429 não é repetido: insistir só prolonga o bloqueio. O cliente recebe o Retry-After.
    if (response.status === 429) {
      throw new WeatherProviderRateLimitedError(
        retryAfterSeconds(response.headers.get('retry-after')),
      );
    }

    if (response.status >= 500) {
      this.logger.warn(`Open-Meteo answered ${String(response.status)}`);
      return RETRY;
    }

    // Outro 4xx é erro nosso na requisição: repetir daria o mesmo resultado.
    if (!response.ok) {
      this.logger.error(`Open-Meteo answered ${String(response.status)}`);
      throw new WeatherProviderUnavailableError();
    }

    return this.parse(response);
  }

  private async parse(response: Response): Promise<Forecast> {
    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      // O timeout da tentativa também vale para a leitura do corpo.
      if (isTimeout(error)) throw new WeatherProviderTimeoutError();

      this.logger.error('Open-Meteo answered a body that is not JSON');
      throw new WeatherProviderUnavailableError();
    }

    const parsed = responseSchema.safeParse(body);
    if (!parsed.success) {
      this.logger.error('Open-Meteo answered a body in an unexpected shape');
      throw new WeatherProviderUnavailableError();
    }

    return toForecast(parsed.data);
  }

  private forecastUrl({ lat, lon }: GeoPoint): URL {
    const base = this.options.baseUrl.endsWith('/')
      ? this.options.baseUrl
      : `${this.options.baseUrl}/`;
    const url = new URL('forecast', base);

    url.searchParams.set('latitude', String(lat));
    url.searchParams.set('longitude', String(lon));
    url.searchParams.set('daily', DAILY_FIELDS.join(','));
    url.searchParams.set('timezone', 'auto');
    url.searchParams.set('forecast_days', String(FORECAST_DAYS));

    return url;
  }

  // O cache é só otimização: se o Mongo falhar, a previsão ainda sai do Open-Meteo.
  private async readCache(key: string): Promise<Forecast | null> {
    try {
      return await this.cache.get(key);
    } catch (error) {
      this.logger.warn(`Forecast cache read failed: ${String(error)}`);
      return null;
    }
  }

  private async writeCache(key: string, forecast: Forecast): Promise<void> {
    try {
      await this.cache.set(key, forecast);
    } catch (error) {
      this.logger.warn(`Forecast cache write failed: ${String(error)}`);
    }
  }
}
