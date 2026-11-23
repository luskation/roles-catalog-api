import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import type * as AppModuleFile from '../src/app.module';
import { Clock } from '../src/shared/domain/clock';
import { setupApp } from '../src/shared/http/setup-app';
import { WeatherProvider } from '../src/weather/application/weather-provider';
import { FakeClock } from './support/fake-clock';
import { FakeWeatherProvider } from './support/fake-weather-provider';
import { UnlimitedThrottlerStorage } from './support/unlimited-throttler-storage';

// The first run downloads the mongod binary.
jest.setTimeout(120_000);

const NOW = '2026-11-19T15:00:00.000Z';
const UNKNOWN_ID = '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f';

const ibirapuera = {
  name: 'Parque Ibirapuera',
  description: 'Maior parque urbano de São Paulo, com lagos, museus e ciclovia.',
  category: 'park',
  environment: 'urban',
  coordinates: { lat: -23.5874, lon: -46.6576 },
};

describe('ETag (e2e)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let db: Db;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    // The AppModule's ConfigModule validates process.env on boot.
    process.env.MONGODB_URI = mongo.getUri();
    process.env.MONGODB_DB = 'roles_e2e_etag';
    process.env.LOG_LEVEL = 'silent';

    // Late import: ConfigModule.forRoot() validates the environment when the AppModule loads.
    const { AppModule } = jest.requireActual<typeof AppModuleFile>('../src/app.module');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(new FakeClock(NOW))
      .overrideProvider(WeatherProvider)
      .useValue(new FakeWeatherProvider())
      .overrideProvider(ThrottlerStorage)
      .useValue(new UnlimitedThrottlerStorage())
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
    // If boot fails, app is undefined and Mongo still has to be stopped.
    await (app as INestApplication | undefined)?.close();
    await mongo.stop();
  });

  beforeEach(async () => {
    await db.collection('locations').deleteMany({});
  });

  const http = (): ReturnType<typeof request> => request(app.getHttpServer());
  const create = (): request.Test => http().post('/v1/locations').send(ibirapuera);

  describe('on create', () => {
    it('answers with the version ETag, the same one a read returns', async () => {
      const created = await create().expect(201).expect('ETag', '"1"');

      await http()
        .get(`/v1/locations/${created.body.id as string}`)
        .expect(200)
        .expect('ETag', String(created.headers.etag));
    });

    it('lets the client update right away with the ETag it got', async () => {
      const created = await create().expect(201);

      await http()
        .patch(`/v1/locations/${created.body.id as string}`)
        .set('If-Match', String(created.headers.etag))
        .send({ name: 'Parque do Ibirapuera' })
        .expect(200)
        .expect('ETag', '"2"');
    });

    it('lets the client delete right away with the ETag it got', async () => {
      const created = await create().expect(201);

      await http()
        .delete(`/v1/locations/${created.body.id as string}`)
        .set('If-Match', String(created.headers.etag))
        .expect(204);
    });
  });

  describe('on responses without a single version', () => {
    it('sends no ETag on the list', async () => {
      await create().expect(201);

      const res = await http().get('/v1/locations').expect(200);

      expect(res.headers).not.toHaveProperty('etag');
    });

    it('sends no ETag on the forecast', async () => {
      const created = await create().expect(201);

      const res = await http()
        .get(`/v1/locations/${created.body.id as string}/forecast`)
        .expect(200);

      expect(res.headers).not.toHaveProperty('etag');
    });
  });

  describe('on errors', () => {
    it.each<[string, () => request.Test]>([
      ['400', () => http().post('/v1/locations').send({})],
      ['404', () => http().get(`/v1/locations/${UNKNOWN_ID}`)],
      ['405', () => http().put('/v1/locations').send({})],
      ['428', () => http().delete(`/v1/locations/${UNKNOWN_ID}`)],
    ])('sends no ETag on a %s', async (status, send) => {
      const res = await send().expect(Number(status));

      expect(res.headers).not.toHaveProperty('etag');
    });

    it('sends no ETag on a 409 or a 412', async () => {
      const created = await create().expect(201);

      const duplicate = await create().expect(409);
      const stale = await http()
        .patch(`/v1/locations/${created.body.id as string}`)
        .set('If-Match', '"7"')
        .send({ name: 'Parque do Ibirapuera' })
        .expect(412);

      expect(duplicate.headers).not.toHaveProperty('etag');
      expect(stale.headers).not.toHaveProperty('etag');
    });
  });
});
