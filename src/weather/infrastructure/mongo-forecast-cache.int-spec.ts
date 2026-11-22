import { type Db, MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import * as os from 'node:os';
import { FakeClock } from '../../../test/support/fake-clock';
import type { Forecast } from '../domain/forecast';
import { FORECASTS_COLLECTION, MongoForecastCache } from './mongo-forecast-cache';

// A primeira execução baixa o binário do mongod.
jest.setTimeout(120_000);

const TTL_SECONDS = 3600;
const KEY = '-23.59,-46.66';

const forecast: Forecast = {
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
  ],
  attribution: {
    provider: 'Open-Meteo',
    url: 'https://open-meteo.com/',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
};

describe('MongoForecastCache', () => {
  let mongo: MongoMemoryServer;
  let client: MongoClient;
  let db: Db;
  let clock: FakeClock;
  let cache: MongoForecastCache;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    // Mesmo ajuste do DatabaseModule: sem ele o driver falha ao carregar o `os` dentro do Jest.
    client = await MongoClient.connect(mongo.getUri(), { runtimeAdapters: { os } });
    db = client.db('roles_test');
  });

  afterAll(async () => {
    await client.close();
    await mongo.stop();
  });

  beforeEach(async () => {
    await db.collection(FORECASTS_COLLECTION).deleteMany({});
    clock = new FakeClock('2026-11-22T12:00:00.000Z');
    cache = new MongoForecastCache(db, clock, TTL_SECONDS);
    await cache.onModuleInit();
  });

  it('creates a TTL index on expiresAt on startup, idempotently', async () => {
    await cache.onModuleInit();

    const indexes = await db.collection(FORECASTS_COLLECTION).indexes();

    expect(indexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'expiresAt_ttl',
          key: { expiresAt: 1 },
          expireAfterSeconds: 0,
        }),
      ]),
    );
  });

  it('returns null on a miss', async () => {
    await expect(cache.get(KEY)).resolves.toBeNull();
  });

  it('returns what was stored, while it is fresh', async () => {
    await cache.set(KEY, forecast);
    clock.advance(TTL_SECONDS * 1000 - 1);

    await expect(cache.get(KEY)).resolves.toEqual(forecast);
  });

  it('stores the expiry as now + TTL, for the TTL index to remove it', async () => {
    await cache.set(KEY, forecast);

    const document = await db.collection(FORECASTS_COLLECTION).findOne({ _id: KEY as never });
    expect(document).toMatchObject({ expiresAt: new Date('2026-11-22T13:00:00.000Z') });
  });

  it('ignores an expired entry the TTL monitor has not removed yet', async () => {
    await cache.set(KEY, forecast);
    clock.advance(TTL_SECONDS * 1000);

    await expect(cache.get(KEY)).resolves.toBeNull();
    // O documento ainda está lá: o TTL do Mongo roda a cada 60 s, não na hora exata.
    await expect(
      db.collection(FORECASTS_COLLECTION).countDocuments({ _id: KEY as never }),
    ).resolves.toBe(1);
  });

  it('replaces the entry and its expiry when stored again', async () => {
    await cache.set(KEY, forecast);
    clock.advance(TTL_SECONDS * 1000);
    const newer = { ...forecast, utcOffsetSeconds: -7200 };

    await cache.set(KEY, newer);

    await expect(cache.get(KEY)).resolves.toEqual(newer);
    await expect(db.collection(FORECASTS_COLLECTION).countDocuments()).resolves.toBe(1);
  });
});
