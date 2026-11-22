import { delay, http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { InMemoryForecastCache } from '../../../test/support/in-memory-forecast-cache';
import type { Forecast } from '../domain/forecast';
import {
  WeatherProviderRateLimitedError,
  WeatherProviderTimeoutError,
  WeatherProviderUnavailableError,
} from '../domain/weather-errors';
import { OpenMeteoWeatherProvider } from './open-meteo-weather-provider';

const BASE_URL = 'https://open-meteo.test/v1';
const FORECAST_URL = `${BASE_URL}/forecast`;
const IBIRAPUERA = { lat: -23.5874, lon: -46.6576 };

// Resposta real do Open-Meteo, reduzida a 2 dos 7 dias.
const openMeteoBody = {
  latitude: -23.625,
  longitude: -46.625,
  timezone: 'America/Sao_Paulo',
  timezone_abbreviation: 'GMT-3',
  utc_offset_seconds: -10800,
  daily_units: {
    time: 'iso8601',
    temperature_2m_max: '°C',
    temperature_2m_min: '°C',
    precipitation_sum: 'mm',
    sunrise: 'iso8601',
    sunset: 'iso8601',
  },
  daily: {
    time: ['2026-11-22', '2026-11-23'],
    temperature_2m_max: [28.4, 25.1],
    temperature_2m_min: [18.2, 17.9],
    precipitation_sum: [0, 12.6],
    sunrise: ['2026-11-22T05:14', '2026-11-23T05:13'],
    sunset: ['2026-11-22T18:38', '2026-11-23T18:39'],
  },
};

const expectedForecast: Forecast = {
  timezone: 'America/Sao_Paulo',
  utcOffsetSeconds: -10800,
  days: [
    {
      date: '2026-11-22',
      temperatureMaxC: 28.4,
      temperatureMinC: 18.2,
      precipitationMm: 0,
      sunrise: '2026-11-22T05:14',
      sunset: '2026-11-22T18:38',
    },
    {
      date: '2026-11-23',
      temperatureMaxC: 25.1,
      temperatureMinC: 17.9,
      precipitationMm: 12.6,
      sunrise: '2026-11-23T05:13',
      sunset: '2026-11-23T18:39',
    },
  ],
  attribution: {
    provider: 'Open-Meteo',
    url: 'https://open-meteo.com/',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
};

const server = setupServer();

describe('OpenMeteoWeatherProvider', () => {
  let cache: InMemoryForecastCache;
  let provider: OpenMeteoWeatherProvider;
  let requests: URL[];

  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  afterAll(() => {
    server.close();
  });

  beforeEach(() => {
    requests = [];
    server.events.on('request:start', ({ request }) => {
      requests.push(new URL(request.url));
    });
    cache = new InMemoryForecastCache();
    // Sem espera entre tentativas e com timeout curto, para o teste não demorar.
    provider = new OpenMeteoWeatherProvider(cache, {
      baseUrl: BASE_URL,
      timeoutMs: 50,
      retryDelaysMs: [0, 0],
    });
  });

  afterEach(() => {
    server.resetHandlers();
    server.events.removeAllListeners();
  });

  // Responde em ordem com cada resposta da lista; a última se repete.
  function respondWith(...responses: (() => Response | Promise<Response>)[]): void {
    let call = 0;
    server.use(
      http.get(FORECAST_URL, () => {
        const respond = responses[Math.min(call, responses.length - 1)];
        call += 1;
        return respond?.() ?? HttpResponse.error();
      }),
    );
  }

  const ok = (): Response => HttpResponse.json(openMeteoBody);
  const serverError = (): Response => new HttpResponse(null, { status: 503 });

  describe('on success', () => {
    it('maps the daily forecast and adds the attribution', async () => {
      respondWith(ok);

      await expect(provider.dailyForecast(IBIRAPUERA)).resolves.toEqual(expectedForecast);
    });

    it('asks for 7 days of the daily fields, in the local time zone, at the rounded coordinate', async () => {
      respondWith(ok);

      await provider.dailyForecast(IBIRAPUERA);

      expect(requests).toHaveLength(1);
      const params = Object.fromEntries(requests[0]?.searchParams ?? []);
      expect(params).toEqual({
        latitude: '-23.59',
        longitude: '-46.66',
        daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,sunrise,sunset',
        timezone: 'auto',
        forecast_days: '7',
      });
    });

    it('keeps missing values as null', async () => {
      respondWith(() =>
        HttpResponse.json({
          ...openMeteoBody,
          daily: {
            ...openMeteoBody.daily,
            time: ['2026-11-22'],
            temperature_2m_max: [null],
            sunrise: [null],
          },
        }),
      );

      const forecast = await provider.dailyForecast(IBIRAPUERA);

      expect(forecast.days[0]).toMatchObject({ temperatureMaxC: null, sunrise: null });
    });
  });

  describe('retries', () => {
    it('retries a 5xx and returns the forecast when a later attempt works', async () => {
      respondWith(serverError, serverError, ok);

      await expect(provider.dailyForecast(IBIRAPUERA)).resolves.toEqual(expectedForecast);
      expect(requests).toHaveLength(3);
    });

    it('gives up after 2 retries with WeatherProviderUnavailableError', async () => {
      respondWith(serverError);

      await expect(provider.dailyForecast(IBIRAPUERA)).rejects.toThrow(
        WeatherProviderUnavailableError,
      );
      expect(requests).toHaveLength(3);
    });

    it('retries a network error', async () => {
      respondWith(() => HttpResponse.error(), ok);

      await expect(provider.dailyForecast(IBIRAPUERA)).resolves.toEqual(expectedForecast);
      expect(requests).toHaveLength(2);
    });

    it('does not retry a 4xx other than 429', async () => {
      respondWith(() => HttpResponse.json({ error: true, reason: 'Invalid' }, { status: 400 }));

      await expect(provider.dailyForecast(IBIRAPUERA)).rejects.toThrow(
        WeatherProviderUnavailableError,
      );
      expect(requests).toHaveLength(1);
    });

    it('treats a body in an unexpected shape as unavailable, without retrying', async () => {
      respondWith(() => HttpResponse.json({ hello: 'world' }));

      await expect(provider.dailyForecast(IBIRAPUERA)).rejects.toThrow(
        WeatherProviderUnavailableError,
      );
      expect(requests).toHaveLength(1);
    });
  });

  describe('rate limit', () => {
    it('fails with WeatherProviderRateLimitedError on 429, passing Retry-After on, without retrying', async () => {
      respondWith(() => new HttpResponse(null, { status: 429, headers: { 'Retry-After': '120' } }));

      const attempt = provider.dailyForecast(IBIRAPUERA);

      await expect(attempt).rejects.toThrow(WeatherProviderRateLimitedError);
      await expect(attempt).rejects.toMatchObject({ details: { retryAfterSeconds: 120 } });
      expect(requests).toHaveLength(1);
    });

    it('uses 60 s when the 429 has no usable Retry-After', async () => {
      respondWith(() => new HttpResponse(null, { status: 429 }));

      await expect(provider.dailyForecast(IBIRAPUERA)).rejects.toMatchObject({
        details: { retryAfterSeconds: 60 },
      });
    });
  });

  describe('timeout', () => {
    it('fails with WeatherProviderTimeoutError when the upstream does not answer in time', async () => {
      respondWith(async () => {
        await delay(500);
        return HttpResponse.json(openMeteoBody);
      });

      await expect(provider.dailyForecast(IBIRAPUERA)).rejects.toThrow(WeatherProviderTimeoutError);
      expect(requests).toHaveLength(1);
    });
  });

  describe('cache', () => {
    it('stores the forecast under the rounded coordinate on a miss', async () => {
      respondWith(ok);

      await provider.dailyForecast(IBIRAPUERA);

      expect(cache.entries.get('-23.59,-46.66')).toEqual(expectedForecast);
    });

    it('answers from the cache on a hit, without calling the upstream', async () => {
      cache.entries.set('-23.59,-46.66', expectedForecast);

      await expect(provider.dailyForecast({ lat: -23.5851, lon: -46.6612 })).resolves.toEqual(
        expectedForecast,
      );
      expect(requests).toHaveLength(0);
    });

    it('does not cache failures', async () => {
      respondWith(serverError);

      await expect(provider.dailyForecast(IBIRAPUERA)).rejects.toThrow();
      expect(cache.entries.size).toBe(0);
    });

    it('still answers from the upstream when the cache fails', async () => {
      respondWith(ok);
      jest.spyOn(cache, 'get').mockRejectedValueOnce(new Error('database down'));
      jest.spyOn(cache, 'set').mockRejectedValueOnce(new Error('database down'));

      await expect(provider.dailyForecast(IBIRAPUERA)).resolves.toEqual(expectedForecast);
    });
  });
});
