import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../shared/config/env.schema';
import { Clock, SystemClock } from '../shared/domain/clock';
import { WeatherProvider } from './application/weather-provider';
import { ForecastCache } from './infrastructure/forecast-cache';
import {
  MongoForecastCache,
  WEATHER_CACHE_TTL_SECONDS,
} from './infrastructure/mongo-forecast-cache';
import {
  DEFAULT_RETRY_DELAYS_MS,
  DEFAULT_TIMEOUT_MS,
  OPEN_METEO_OPTIONS,
  type OpenMeteoOptions,
  OpenMeteoWeatherProvider,
} from './infrastructure/open-meteo-weather-provider';

// Só o port sai daqui: quem usa a previsão não sabe que existe Open-Meteo nem cache.
@Module({
  providers: [
    { provide: Clock, useClass: SystemClock },
    { provide: ForecastCache, useClass: MongoForecastCache },
    {
      provide: WEATHER_CACHE_TTL_SECONDS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): number =>
        config.get('WEATHER_CACHE_TTL_SECONDS', { infer: true }),
    },
    {
      provide: OPEN_METEO_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): OpenMeteoOptions => ({
        baseUrl: config.get('OPEN_METEO_BASE_URL', { infer: true }),
        timeoutMs: DEFAULT_TIMEOUT_MS,
        retryDelaysMs: DEFAULT_RETRY_DELAYS_MS,
      }),
    },
    { provide: WeatherProvider, useClass: OpenMeteoWeatherProvider },
  ],
  exports: [WeatherProvider],
})
export class WeatherModule {}
