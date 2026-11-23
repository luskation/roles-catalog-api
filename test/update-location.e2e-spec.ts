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
import { FakeClock } from './support/fake-clock';
import { UnlimitedThrottlerStorage } from './support/unlimited-throttler-storage';

// A primeira execução baixa o binário do mongod.
jest.setTimeout(120_000);

const CREATED_AT = '2026-11-19T15:00:00.000Z';
const EDITED_AT = '2026-11-20T18:30:00.000Z';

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

interface LocationBody {
  id: string;
  name: string;
  lastEditedAt: string | null;
}

describe('PATCH /v1/locations/:id (e2e)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let db: Db;
  const clock = new FakeClock(CREATED_AT);

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    // O ConfigModule do AppModule valida o process.env no boot.
    process.env.MONGODB_URI = mongo.getUri();
    process.env.MONGODB_DB = 'roles_e2e_update';
    process.env.LOG_LEVEL = 'silent';

    // Import tardio: o ConfigModule.forRoot() valida o ambiente quando o AppModule é carregado.
    const { AppModule } = jest.requireActual<typeof AppModuleFile>('../src/app.module');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(clock)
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

  let location: LocationBody;

  beforeEach(async () => {
    await db.collection('locations').deleteMany({});
    clock.set(CREATED_AT);
    location = await create(ibirapuera);
    clock.set(EDITED_AT);
  });

  async function create(body: object): Promise<LocationBody> {
    const res = await request(app.getHttpServer()).post('/v1/locations').send(body).expect(201);
    return res.body as LocationBody;
  }

  const patch = (body: unknown, ifMatch: string | null = '"1"', id = location.id): request.Test => {
    const req = request(app.getHttpServer()).patch(`/v1/locations/${id}`);
    if (ifMatch !== null) req.set('If-Match', ifMatch);
    return req.send(body as object);
  };

  const stored = (): Promise<unknown> =>
    db.collection('locations').findOne({ _id: location.id as never });

  describe('when the update is valid', () => {
    it('answers 200 with the updated location and the new ETag', async () => {
      const res = await patch({ name: 'Parque do Ibirapuera' }).expect(200).expect('ETag', '"2"');

      expect(res.body).toEqual({
        ...location,
        name: 'Parque do Ibirapuera',
        updatedAt: EDITED_AT,
        lastEditedAt: EDITED_AT,
      });
    });

    it('persists the update, so the next read carries the new ETag', async () => {
      await patch({ name: 'Parque do Ibirapuera' }).expect(200);

      const res = await request(app.getHttpServer())
        .get(`/v1/locations/${location.id}`)
        .expect(200)
        .expect('ETag', '"2"');

      expect((res.body as LocationBody).name).toBe('Parque do Ibirapuera');
    });

    it('updates every editable field at once', async () => {
      const changes = {
        name: 'Lago do Ibirapuera',
        description: 'Lago no meio do parque, com pedalinhos e patos.',
        category: 'lake',
        environment: 'nature',
        coordinates: north(300),
      };

      const res = await patch(changes).expect(200);

      expect(res.body).toMatchObject(changes);
    });

    it('answers a no-op update with 200 and the same ETag, without counting as an edit', async () => {
      const res = await patch({ name: '  Parque   Ibirapuera ' }).expect(200).expect('ETag', '"1"');

      expect(res.body).toEqual(location);
      expect(await stored()).toMatchObject({ version: 1, lastEditedAt: null });
    });
  });

  describe('If-Match', () => {
    it('answers 428 when If-Match is missing', async () => {
      const res = await patch({ name: 'Parque do Ibirapuera' }, null)
        .expect(428)
        .expect('Content-Type', /application\/problem\+json/);

      expect(res.body).toMatchObject({
        type: 'about:blank',
        title: 'Precondition Required',
        status: 428,
        detail:
          'The If-Match header is required. Send the ETag from the last read of this location.',
      });
    });

    it('answers 428 to the wildcard, which would skip the lost-update check', async () => {
      const res = await patch({ name: 'Parque do Ibirapuera' }, '*').expect(428);

      expect(res.body).toMatchObject({
        type: 'about:blank',
        status: 428,
        detail: 'If-Match: * is not accepted. Send the ETag from the last read of this location.',
      });
      expect(await stored()).toMatchObject({ version: 1, name: 'Parque Ibirapuera' });
    });

    it.each([
      ['an old version', '"2"'],
      ['a weak ETag', 'W/"1"'],
      ['garbage', 'abc'],
    ])('answers 412 to %s and changes nothing', async (_, ifMatch) => {
      const res = await patch({ name: 'Parque do Ibirapuera' }, ifMatch).expect(412);

      expect(res.body).toMatchObject({
        type: 'about:blank',
        title: 'Precondition Failed',
        status: 412,
        detail: `Location ${location.id} has changed since it was read. Get it again and retry with the new ETag.`,
      });
      expect(await stored()).toMatchObject({ version: 1, name: 'Parque Ibirapuera' });
    });

    it('rejects a second update made with the ETag the first one replaced', async () => {
      await patch({ name: 'Parque do Ibirapuera' }).expect(200);

      await patch({ name: 'Parque Ibirapuera Novo' }).expect(412);
    });

    it('lets only one of two concurrent updates from the same version through', async () => {
      const responses = await Promise.all([
        patch({ name: 'Parque do Ibirapuera' }),
        patch({ description: 'Parque com lagos, museus e muita sombra.' }),
      ]);

      expect(responses.map((res) => res.status).sort()).toEqual([200, 412]);
      expect(await stored()).toMatchObject({ version: 2 });
    });
  });

  describe('when the update is invalid', () => {
    it('rejects an empty body with 400', async () => {
      const res = await patch({}).expect(400);

      expect(res.body).toMatchObject({
        status: 400,
        errors: [{ pointer: '', detail: 'must contain at least one field' }],
      });
    });

    it.each([
      ['id', { id: '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f' }],
      ['version', { version: 7 }],
      ['createdAt', { createdAt: '2020-01-01T00:00:00.000Z' }],
    ])('rejects %s as an unknown field', async (field, body) => {
      const res = await patch(body).expect(400);

      expect(res.body).toMatchObject({
        errors: [{ pointer: `/${field}`, detail: 'Unknown field.' }],
      });
    });

    it('reapplies the creation rules to the changed fields', async () => {
      const res = await patch({ name: 'ab', coordinates: { lat: 91, lon: 0 } }).expect(400);

      expect(res.body).toMatchObject({
        errors: [
          { pointer: '/name', detail: 'must be between 3 and 100 characters', min: 3 },
          { pointer: '/coordinates/lat', detail: 'must be between -90 and 90', max: 90 },
        ],
      });
    });

    it('requires both lat and lon when changing the coordinates', async () => {
      const res = await patch({ coordinates: { lat: -23.5 } }).expect(400);

      expect(res.body).toMatchObject({
        errors: [{ pointer: '/coordinates/lon', detail: 'is required' }],
      });
    });

    it('answers 422 when the final category and environment do not match', async () => {
      const res = await patch({ category: 'trail' }).expect(422);

      expect(res.body).toMatchObject({
        title: 'Incompatible environment',
        category: 'trail',
        environment: 'urban',
      });
    });

    it('answers 404 for an unknown id', async () => {
      await patch(
        { name: 'Parque do Ibirapuera' },
        '"1"',
        '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f',
      ).expect(404);
    });

    it('answers 400 for a malformed id', async () => {
      const res = await patch({ name: 'Parque do Ibirapuera' }, '"1"', 'not-a-uuid').expect(400);

      expect(res.body).toMatchObject({
        errors: [{ parameter: 'id', detail: 'must be a valid UUID' }],
      });
    });

    it('answers 415 without a JSON body', async () => {
      await request(app.getHttpServer())
        .patch(`/v1/locations/${location.id}`)
        .set('If-Match', '"1"')
        .set('Content-Type', 'text/plain')
        .send('name=Parque')
        .expect(415);
    });
  });

  describe('duplicate detection (RN-03)', () => {
    it('answers 409 when a rename makes it a duplicate of a nearby location', async () => {
      const other = await create({
        ...ibirapuera,
        name: 'Parque Villa-Lobos',
        coordinates: north(40),
      });

      const res = await patch({ name: 'Parque do Ibirapuera' }, '"1"', other.id).expect(409);

      expect(res.body).toMatchObject({ conflictingLocationId: location.id, distanceMeters: 40 });
    });

    it('never conflicts with itself when it moves a few meters', async () => {
      await patch({ coordinates: north(5) }).expect(200);
    });
  });

  it('documents the operation in OpenAPI', async () => {
    const res = await request(app.getHttpServer()).get('/docs-json').expect(200);
    const operation = (
      res.body as {
        paths: Record<
          string,
          Record<string, { operationId: string; responses: object; parameters: { name: string }[] }>
        >;
      }
    ).paths['/v1/locations/{id}']?.patch;

    expect(operation?.operationId).toBe('updateLocation');
    expect(Object.keys(operation?.responses ?? {}).sort()).toEqual([
      '200',
      '400',
      '404',
      '405',
      '409',
      '412',
      '413',
      '415',
      '422',
      '428',
      '429',
      '500',
    ]);
    expect(operation?.parameters.map((parameter) => parameter.name)).toContain('If-Match');
  });
});
