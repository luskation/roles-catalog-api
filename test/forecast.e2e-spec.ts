import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import type * as AppModuleFile from '../src/app.module';
import { setupApp } from '../src/shared/http/setup-app';
import { WeatherProvider } from '../src/weather/application/weather-provider';
import {
  WeatherProviderRateLimitedError,
  WeatherProviderTimeoutError,
  WeatherProviderUnavailableError,
} from '../src/weather/domain/weather-errors';
import { FakeWeatherProvider, SAMPLE_FORECAST } from './support/fake-weather-provider';

// A primeira execução baixa o binário do mongod.
jest.setTimeout(120_000);

const UNKNOWN_ID = '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f';

const ibirapuera = {
  name: 'Parque Ibirapuera',
  description: 'Maior parque urbano de São Paulo, com lagos, museus e ciclovia.',
  category: 'park',
  environment: 'urban',
  coordinates: { lat: -23.5874, lon: -46.6576 },
};

describe('GET /v1/locations/:id/forecast (e2e)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let db: Db;
  let weather: FakeWeatherProvider;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    // O ConfigModule do AppModule valida o process.env no boot.
    process.env.MONGODB_URI = mongo.getUri();
    process.env.MONGODB_DB = 'roles_e2e_forecast';
    process.env.LOG_LEVEL = 'silent';

    // Import tardio: o ConfigModule.forRoot() valida o ambiente quando o AppModule é carregado.
    const { AppModule } = jest.requireActual<typeof AppModuleFile>('../src/app.module');

    weather = new FakeWeatherProvider();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(WeatherProvider)
      .useValue(weather)
      .compile();

    const nestApp = moduleRef.createNestApplication<NestExpressApplication>({
      bodyParser: false,
      logger: false,
    });
    setupApp(nestApp);
    app = await nestApp.init();
    db = app.get(Db);
  });

  afterAll(async () => {
    // Se o boot falhar, app fica undefined e o Mongo ainda precisa ser desligado.
    await (app as INestApplication | undefined)?.close();
    await mongo.stop();
  });

  let locationId: string;

  beforeEach(async () => {
    await db.collection('locations').deleteMany({});
    weather.requested.length = 0;
    weather.failWith(null);
    const res = await request(app.getHttpServer())
      .post('/v1/locations')
      .send(ibirapuera)
      .expect(201);
    locationId = (res.body as { id: string }).id;
  });

  const forecast = (id = locationId): request.Test =>
    request(app.getHttpServer()).get(`/v1/locations/${id}/forecast`);

  describe('when the provider answers', () => {
    it('answers 200 with 7 days and the attribution', async () => {
      const res = await forecast()
        .expect(200)
        .expect('Content-Type', /application\/json/);

      expect(res.body).toEqual({
        locationId,
        timezone: 'America/Sao_Paulo',
        utcOffsetSeconds: -10800,
        days: SAMPLE_FORECAST.days,
        attribution: {
          provider: 'Open-Meteo',
          url: 'https://open-meteo.com/',
          license: 'CC BY 4.0',
          licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
        },
      });
      expect((res.body as { days: unknown[] }).days).toHaveLength(7);
    });

    it('asks for the forecast at the location coordinates', async () => {
      await forecast().expect(200);

      expect(weather.requested).toEqual([{ lat: -23.5874, lon: -46.6576 }]);
    });
  });

  describe('when the provider fails', () => {
    it('answers 502 when it is unavailable', async () => {
      weather.failWith(new WeatherProviderUnavailableError());

      const res = await forecast()
        .expect(502)
        .expect('Content-Type', /application\/problem\+json/);

      expect(res.body).toMatchObject({
        type: 'about:blank',
        title: 'Bad Gateway',
        status: 502,
        detail: 'The weather provider is unavailable. Try again later.',
        instance: res.headers['x-request-id'],
      });
    });

    it('answers 503 with Retry-After when it is rate limiting, never 429', async () => {
      weather.failWith(new WeatherProviderRateLimitedError(120));

      const res = await forecast().expect(503).expect('Retry-After', '120');

      expect(res.body).toMatchObject({
        type: 'about:blank',
        title: 'Service Unavailable',
        status: 503,
        retryAfterSeconds: 120,
      });
    });

    it('answers 504 when it times out', async () => {
      weather.failWith(new WeatherProviderTimeoutError());

      const res = await forecast().expect(504);

      expect(res.body).toMatchObject({ title: 'Gateway Timeout', status: 504 });
    });
  });

  describe('when the request is invalid', () => {
    it('answers 404 for an unknown id, without calling the provider', async () => {
      const res = await forecast(UNKNOWN_ID).expect(404);

      expect(res.body).toMatchObject({ detail: `Location ${UNKNOWN_ID} was not found.` });
      expect(weather.requested).toEqual([]);
    });

    it('answers 400 for a malformed id', async () => {
      const res = await forecast('not-a-uuid').expect(400);

      expect(res.body).toMatchObject({
        errors: [{ parameter: 'id', detail: 'must be a valid UUID' }],
      });
    });

    it('answers 405 with Allow to other methods', async () => {
      const res = await request(app.getHttpServer())
        .post(`/v1/locations/${locationId}/forecast`)
        .send({})
        .expect(405);

      expect(res.headers.allow).toBe('GET, HEAD');
    });
  });

  it('documents the operation in OpenAPI', async () => {
    const res = await request(app.getHttpServer()).get('/docs-json').expect(200);
    const operation = (
      res.body as {
        paths: Record<
          string,
          Record<string, { operationId: string; responses: Record<string, { headers?: object }> }>
        >;
      }
    ).paths['/v1/locations/{id}/forecast']?.get;

    expect(operation?.operationId).toBe('getLocationForecast');
    expect(Object.keys(operation?.responses ?? {}).sort()).toEqual([
      '200',
      '400',
      '404',
      '405',
      '429',
      '500',
      '502',
      '503',
      '504',
    ]);
    expect(Object.keys(operation?.responses['503']?.headers ?? {})).toContain('Retry-After');
  });
});
