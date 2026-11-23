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

const NOW = '2026-11-19T15:00:00.000Z';

const validBody = {
  name: 'Parque Ibirapuera',
  description: 'Maior parque urbano de São Paulo, com lagos, museus e ciclovia.',
  category: 'park',
  environment: 'urban',
  coordinates: { lat: -23.5874, lon: -46.6576 },
};

describe('POST /v1/locations (e2e)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let db: Db;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    // O ConfigModule do AppModule valida o process.env no boot.
    process.env.MONGODB_URI = mongo.getUri();
    process.env.MONGODB_DB = 'roles_e2e';
    process.env.LOG_LEVEL = 'silent';

    // Import tardio: o ConfigModule.forRoot() valida o ambiente quando o AppModule é carregado,então as variáveis acima precisam existir antes.
    const { AppModule } = jest.requireActual<typeof AppModuleFile>('../src/app.module');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(new FakeClock(NOW))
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
  });

  const post = (body: unknown): request.Test =>
    request(app.getHttpServer())
      .post('/v1/locations')
      .send(body as object);

  describe('when the payload is valid', () => {
    it('answers 201 with the public representation and a Location header', async () => {
      const res = await post(validBody).expect(201);

      expect(res.body).toEqual({
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        name: 'Parque Ibirapuera',
        description: validBody.description,
        category: 'park',
        environment: 'urban',
        coordinates: { lat: -23.5874, lon: -46.6576 },
        createdAt: NOW,
        updatedAt: NOW,
        lastEditedAt: null,
      });
      expect(res.headers.location).toBe(`/v1/locations/${res.body.id as string}`);
    });

    it('never exposes _id, GeoJSON or version', async () => {
      const res = await post(validBody).expect(201);

      expect(res.body).not.toHaveProperty('_id');
      expect(res.body).not.toHaveProperty('location');
      expect(res.body).not.toHaveProperty('version');
    });

    it('stores the coordinates as a GeoJSON point, immediately available', async () => {
      const res = await post(validBody).expect(201);

      const stored = await db.collection('locations').findOne({ _id: res.body.id });

      expect(stored).toMatchObject({
        location: { type: 'Point', coordinates: [-46.6576, -23.5874] },
        nameNormalized: 'parque ibirapuera',
        version: 1,
      });
    });

    it('normalizes the name and trims the description', async () => {
      const res = await post({
        ...validBody,
        name: '  Parque   Ibirapuera ',
        description: `   ${validBody.description}   `,
      }).expect(201);

      expect(res.body).toMatchObject({
        name: 'Parque Ibirapuera',
        description: validBody.description,
      });
    });

    it('accepts a name whose length only fits when counted in characters', async () => {
      // 100 emojis: 100 caracteres, mas 200 unidades UTF-16.
      await post({ ...validBody, name: '🌳'.repeat(100) }).expect(201);
    });
  });

  describe('when the payload is invalid', () => {
    it.each([
      ['name', { name: undefined }],
      ['description', { description: undefined }],
      ['category', { category: undefined }],
      ['environment', { environment: undefined }],
      ['coordinates', { coordinates: undefined }],
    ])('rejects a missing %s with 400', async (field, override) => {
      const res = await post({ ...validBody, ...override }).expect(400);

      expect(res.body.errors).toEqual([expect.objectContaining({ pointer: `/${field}` })]);
    });

    it('answers a missing name with the full problem details', async () => {
      const res = await post({ ...validBody, name: undefined }).expect(400);

      expect(res.headers['content-type']).toBe('application/problem+json; charset=utf-8');
      expect(res.body).toEqual({
        type: 'about:blank',
        title: 'Bad Request',
        status: 400,
        detail: 'The request contains invalid fields.',
        errors: [{ pointer: '/name', detail: 'is required' }],
        instance: res.headers['x-request-id'],
      });
    });

    it('rejects unknown fields, blocking mass assignment', async () => {
      const res = await post({ ...validBody, id: 'mine', version: 99 }).expect(400);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          { pointer: '/id', detail: 'Unknown field.' },
          { pointer: '/version', detail: 'Unknown field.' },
        ]),
      );
    });

    it('rejects a NoSQL operator in place of a value', async () => {
      const res = await post({ ...validBody, name: { $ne: null } }).expect(400);

      expect(res.body.errors).toEqual([expect.objectContaining({ pointer: '/name' })]);
    });

    it('reports length limits with min and max', async () => {
      const res = await post({ ...validBody, name: 'ab', description: 'x'.repeat(281) }).expect(
        400,
      );

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          { pointer: '/name', detail: 'must be between 3 and 100 characters', min: 3 },
          { pointer: '/description', detail: 'must be between 10 and 280 characters', max: 280 },
        ]),
      );
    });

    it('rejects coordinates out of range and unknown categories', async () => {
      const res = await post({
        ...validBody,
        category: 'volcano',
        coordinates: { lat: 91, lon: -181 },
      }).expect(400);

      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          {
            pointer: '/category',
            detail:
              'must be one of: trail, waterfall, peak, camp_site, viewpoint, beach, nature_reserve, lake, park, botanical_garden',
          },
          { pointer: '/coordinates/lat', detail: 'must be between -90 and 90', max: 90 },
          { pointer: '/coordinates/lon', detail: 'must be between -180 and 180', min: -180 },
        ]),
      );
    });

    it('rejects a category in an environment it does not allow with 422', async () => {
      const res = await post({ ...validBody, category: 'trail', environment: 'urban' }).expect(422);

      expect(res.headers['content-type']).toBe('application/problem+json; charset=utf-8');
      expect(res.body).toMatchObject({
        type: expect.stringMatching(/docs\/errors\.md#incompatible-environment$/),
        status: 422,
        category: 'trail',
        environment: 'urban',
        allowedEnvironments: ['nature'],
      });
    });

    it('saves nothing when the request is rejected', async () => {
      await post({ ...validBody, category: 'trail', environment: 'urban' }).expect(422);
      await post({ ...validBody, name: 'ab' }).expect(400);

      expect(await db.collection('locations').countDocuments()).toBe(0);
    });

    it('rejects a non-JSON body with 415', async () => {
      await request(app.getHttpServer())
        .post('/v1/locations')
        .set('Content-Type', 'text/plain')
        .send('name=Parque')
        .expect(415);
    });
  });

  it('answers other methods on the collection with 405', async () => {
    const res = await request(app.getHttpServer()).delete('/v1/locations').expect(405);

    expect(res.headers.allow).toBe('GET, HEAD, POST');
  });

  it('documents the operation in OpenAPI', async () => {
    const res = await request(app.getHttpServer()).get('/docs-json').expect(200);
    const operation = res.body.paths['/v1/locations'].post;

    expect(operation.operationId).toBe('createLocation');
    expect(Object.keys(operation.responses).sort()).toEqual([
      '201',
      '400',
      '405',
      '409',
      '413',
      '415',
      '422',
      '429',
      '500',
    ]);
    expect(operation.responses['201'].headers).toHaveProperty('Location');
    expect(operation.responses['201'].headers).toHaveProperty('ETag');
  });

  it('documents 405 with Allow on every operation', async () => {
    const res = await request(app.getHttpServer()).get('/docs-json').expect(200);
    const paths = res.body.paths as Record<
      string,
      Record<string, { responses: Record<string, { headers?: object }> }>
    >;
    const operations = Object.values(paths).flatMap((path) => Object.values(path));

    expect(operations).toHaveLength(6);
    for (const operation of operations) {
      expect(operation.responses['405']?.headers).toHaveProperty('Allow');
    }
  });
});
