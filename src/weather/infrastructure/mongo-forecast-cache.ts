import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { type Collection, Db } from 'mongodb';
import { Clock } from '../../shared/domain/clock';
import type { Forecast } from '../domain/forecast';
import { ForecastCache } from './forecast-cache';

export const FORECASTS_COLLECTION = 'weather_forecasts';

// Token de DI do TTL do cache, em segundos (WEATHER_CACHE_TTL_SECONDS).
export const WEATHER_CACHE_TTL_SECONDS = Symbol('WEATHER_CACHE_TTL_SECONDS');

interface ForecastDocument {
  _id: string;
  forecast: Forecast;
  expiresAt: Date;
}

@Injectable()
export class MongoForecastCache extends ForecastCache implements OnModuleInit {
  private readonly collection: Collection<ForecastDocument>;

  constructor(
    @Inject(Db) db: Db,
    private readonly clock: Clock,
    @Inject(WEATHER_CACHE_TTL_SECONDS) private readonly ttlSeconds: number,
  ) {
    super();
    this.collection = db.collection<ForecastDocument>(FORECASTS_COLLECTION);
  }

  async onModuleInit(): Promise<void> {
    // expireAfterSeconds 0: o documento vence no próprio expiresAt. Assim mudar o TTL no .env
    // vale para as próximas gravações sem precisar recriar o índice.
    await this.collection.createIndexes([
      { key: { expiresAt: 1 }, name: 'expiresAt_ttl', expireAfterSeconds: 0 },
    ]);
  }

  async get(key: string): Promise<Forecast | null> {
    // O monitor de TTL do Mongo roda a cada 60 s, então um documento vencido pode ainda estar lá: a leitura confere a validade.
    const document = await this.collection.findOne(
      { _id: key, expiresAt: { $gt: this.clock.now() } },
      { projection: { forecast: 1 } },
    );
    return document?.forecast ?? null;
  }

  async set(key: string, forecast: Forecast): Promise<void> {
    const expiresAt = new Date(this.clock.now().getTime() + this.ttlSeconds * 1000);
    await this.collection.replaceOne({ _id: key }, { forecast, expiresAt }, { upsert: true });
  }
}
