import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import type * as AppModuleFile from '../src/app.module';
import { Clock } from '../src/shared/domain/clock';
import { setupApp } from '../src/shared/http/setup-app';
import { FakeClock } from './support/fake-clock';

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

interface LocationBody {
  id: string;
}

describe('DELETE /v1/locations/:id (e2e)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let db: Db;
  const clock = new FakeClock('2026-11-19T15:00:00.000Z');

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    // O ConfigModule do AppModule valida o process.env no boot.
    process.env.MONGODB_URI = mongo.getUri();
    process.env.MONGODB_DB = 'roles_e2e_delete';
    process.env.LOG_LEVEL = 'silent';

    // Import tardio: o ConfigModule.forRoot() valida o ambiente quando o AppModule é carregado.
    const { AppModule } = jest.requireActual<typeof AppModuleFile>('../src/app.module');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(clock)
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
    clock.set('2026-11-19T15:00:00.000Z');
    location = await create();
  });

  async function create(): Promise<LocationBody> {
    const res = await request(app.getHttpServer())
      .post('/v1/locations')
      .send(ibirapuera)
      .expect(201);
    return res.body as LocationBody;
  }

  const remove = (ifMatch: string | null = '"1"', id = location.id): request.Test => {
    const req = request(app.getHttpServer()).delete(`/v1/locations/${id}`);
    if (ifMatch !== null) req.set('If-Match', ifMatch);
    return req;
  };

  const count = (): Promise<number> =>
    db.collection('locations').countDocuments({ _id: location.id as never });

  describe('when the delete is valid', () => {
    it('answers 204 with no body and removes the document', async () => {
      const res = await remove().expect(204);

      expect(res.text).toBe('');
      expect(res.headers['x-request-id']).toEqual(expect.any(String));
      expect(await count()).toBe(0);
    });

    it('makes the location unreachable afterwards', async () => {
      await remove().expect(204);

      await request(app.getHttpServer()).get(`/v1/locations/${location.id}`).expect(404);
      await remove().expect(404);
    });

    it('frees the place, so the same location can be registered again', async () => {
      await remove().expect(204);

      await create();
    });

    it('accepts the ETag of the latest version after an edit', async () => {
      await request(app.getHttpServer())
        .patch(`/v1/locations/${location.id}`)
        .set('If-Match', '"1"')
        .send({ name: 'Parque do Ibirapuera' })
        .expect(200);

      await remove('"1"').expect(412);
      await remove('"2"').expect(204);
    });
  });

  describe('If-Match', () => {
    it('answers 428 when If-Match is missing and keeps the location', async () => {
      const res = await remove(null)
        .expect(428)
        .expect('Content-Type', /application\/problem\+json/);

      expect(res.body).toMatchObject({
        type: 'about:blank',
        title: 'Precondition Required',
        status: 428,
        detail:
          'The If-Match header is required. Send the ETag from the last read of this location.',
      });
      expect(await count()).toBe(1);
    });

    it('answers 428 to the wildcard and keeps the location', async () => {
      const res = await remove('*').expect(428);

      expect(res.body).toMatchObject({
        type: 'about:blank',
        status: 428,
        detail: 'If-Match: * is not accepted. Send the ETag from the last read of this location.',
      });
      expect(await count()).toBe(1);
    });

    it.each([
      ['an old version', '"2"'],
      ['a weak ETag', 'W/"1"'],
      ['garbage', 'abc'],
    ])('answers 412 to %s and keeps the location', async (_, ifMatch) => {
      const res = await remove(ifMatch).expect(412);

      expect(res.body).toMatchObject({
        type: 'about:blank',
        title: 'Precondition Failed',
        status: 412,
        detail: `Location ${location.id} has changed since it was read. Get it again and retry with the new ETag.`,
      });
      expect(await count()).toBe(1);
    });
  });

  describe('when the request is invalid', () => {
    it('answers 404 for an unknown id', async () => {
      const res = await remove('"1"', UNKNOWN_ID).expect(404);

      expect(res.body).toMatchObject({
        type: 'about:blank',
        status: 404,
        detail: `Location ${UNKNOWN_ID} was not found.`,
      });
    });

    it('answers 400 for a malformed id', async () => {
      const res = await remove('"1"', 'not-a-uuid').expect(400);

      expect(res.body).toMatchObject({
        errors: [{ parameter: 'id', detail: 'must be a valid UUID' }],
      });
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
    ).paths['/v1/locations/{id}']?.delete;

    expect(operation?.operationId).toBe('deleteLocation');
    expect(Object.keys(operation?.responses ?? {}).sort()).toEqual([
      '204',
      '400',
      '404',
      '405',
      '412',
      '428',
      '429',
      '500',
    ]);
    expect(operation?.parameters.map((parameter) => parameter.name)).toContain('If-Match');
  });
});
