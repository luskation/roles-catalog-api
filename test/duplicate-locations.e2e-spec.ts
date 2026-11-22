import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import type * as AppModuleFile from '../src/app.module';
import { LocationRepository } from '../src/locations/application/location.repository';
import { Clock } from '../src/shared/domain/clock';
import { setupApp } from '../src/shared/http/setup-app';
import { FakeClock } from './support/fake-clock';
import { UnlimitedThrottlerStorage } from './support/unlimited-throttler-storage';

// A primeira execução baixa o binário do mongod.
jest.setTimeout(120_000);

const ibirapuera = {
  name: 'Parque Ibirapuera',
  description: 'Maior parque urbano de São Paulo, com lagos, museus e ciclovia.',
  category: 'park',
  environment: 'urban',
  coordinates: { lat: -23.5874, lon: -46.6576 },
};

// Desloca para o norte em metros, no raio que o MongoDB usa.
const north = (meters: number): { lat: number; lon: number } => ({
  lat: ibirapuera.coordinates.lat + (meters / 6_378_100) * (180 / Math.PI),
  lon: ibirapuera.coordinates.lon,
});

describe('Duplicate locations (e2e)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let db: Db;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    // O ConfigModule do AppModule valida o process.env no boot.
    process.env.MONGODB_URI = mongo.getUri();
    process.env.MONGODB_DB = 'roles_e2e_duplicate';
    process.env.LOG_LEVEL = 'silent';
    process.env.DUPLICATE_RADIUS_METERS = '100';

    // Import tardio: o ConfigModule.forRoot() valida o ambiente quando o AppModule é carregado.
    const { AppModule } = jest.requireActual<typeof AppModuleFile>('../src/app.module');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(new FakeClock('2026-11-19T15:00:00.000Z'))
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
    // Se o boot falhar, app fica undefined e o Mongo ainda precisa ser desligado.
    await (app as INestApplication | undefined)?.close();
    await mongo.stop();
  });

  beforeEach(async () => {
    await db.collection('locations').deleteMany({});
    jest.restoreAllMocks();
  });

  const post = (body: object): request.Test =>
    request(app.getHttpServer()).post('/v1/locations').send(body);

  const count = (): Promise<number> => db.collection('locations').countDocuments();

  it('rejects the same park with a similar name 40 m away (narrative scenario)', async () => {
    const original = await post(ibirapuera).expect(201);

    const res = await post({ ...ibirapuera, name: 'Parque do Ibirapuera', coordinates: north(40) })
      .expect(409)
      .expect('Content-Type', /application\/problem\+json/);

    expect(res.body).toEqual({
      type: 'https://github.com/luskation/roles-catalog-api/blob/main/docs/errors.md#duplicate-location',
      title: 'Duplicate location',
      status: 409,
      detail: 'A similar location of the same category already exists 40 m away.',
      conflictingLocationId: (original.body as { id: string }).id,
      distanceMeters: 40,
      instance: res.headers['x-request-id'],
    });
    expect(await count()).toBe(1);
  });

  it.each([
    ['a typo', 'Parque Ibirapuerra'],
    ['the words in another order', 'Ibirapuera Parque'],
    ['different case and punctuation', 'PARQUE IBIRAPUERA!'],
  ])('rejects %s as a duplicate', async (_, name) => {
    await post(ibirapuera).expect(201);

    await post({ ...ibirapuera, name, coordinates: north(10) }).expect(409);
  });

  it('counts exactly 100 m as a duplicate', async () => {
    await post(ibirapuera).expect(201);

    const res = await post({ ...ibirapuera, coordinates: north(100) }).expect(409);

    expect(res.body).toMatchObject({ distanceMeters: 100 });
  });

  it('accepts the same name beyond the radius', async () => {
    await post(ibirapuera).expect(201);

    await post({ ...ibirapuera, coordinates: north(101) }).expect(201);
  });

  it('accepts a different name at the same point', async () => {
    await post(ibirapuera).expect(201);

    await post({ ...ibirapuera, name: 'Parque Villa-Lobos' }).expect(201);
  });

  it('accepts another category with the same name at the same point', async () => {
    await post(ibirapuera).expect(201);

    await post({
      ...ibirapuera,
      name: 'Lago Ibirapuera',
      category: 'lake',
      environment: 'urban',
    }).expect(201);
  });

  it('lets exactly one of several concurrent identical requests through', async () => {
    const responses = await Promise.all(Array.from({ length: 5 }, () => post(ibirapuera)));

    expect(responses.map((res) => res.status).sort()).toEqual([201, 409, 409, 409, 409]);
    expect(await count()).toBe(1);
  });

  it('fails closed: when the check fails, answers 500 and saves nothing', async () => {
    jest
      .spyOn(app.get(LocationRepository), 'findNearby')
      .mockRejectedValueOnce(new Error('database down'));

    const res = await post(ibirapuera).expect(500);

    expect(res.body).toMatchObject({ status: 500, detail: 'An unexpected error occurred.' });
    expect(await count()).toBe(0);
  });
});
