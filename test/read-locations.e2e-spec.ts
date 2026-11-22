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

const ONE_HOUR = 60 * 60 * 1000;

const park = {
  name: 'Parque Ibirapuera',
  description: 'Maior parque urbano de São Paulo, com lagos, museus e ciclovia.',
  category: 'park',
  environment: 'urban',
  coordinates: { lat: -23.5874, lon: -46.6576 },
};

const peak = {
  name: 'Pico do Jaraguá',
  description: 'Ponto mais alto da cidade de São Paulo, com trilhas.',
  category: 'peak',
  environment: 'nature',
  coordinates: { lat: -23.4566, lon: -46.7667 },
};

const lake = {
  name: 'Lago do Taboão',
  description: 'Lago cercado de mata, bom para caminhar no fim da tarde.',
  category: 'lake',
  environment: 'nature',
  coordinates: { lat: -23.6011, lon: -46.7942 },
};

interface LocationBody {
  id: string;
  name: string;
}

describe('GET /v1/locations (e2e)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let db: Db;
  const clock = new FakeClock('2026-11-19T10:00:00.000Z');

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    // O ConfigModule do AppModule valida o process.env no boot.
    process.env.MONGODB_URI = mongo.getUri();
    process.env.MONGODB_DB = 'roles_e2e_read';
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

  beforeEach(async () => {
    await db.collection('locations').deleteMany({});
    clock.set('2026-11-19T10:00:00.000Z');
  });

  // Cadastra pela própria API, uma hora depois do anterior, para a ordem ser previsível.
  const create = async (body: object): Promise<LocationBody> => {
    clock.advance(ONE_HOUR);
    const res = await request(app.getHttpServer()).post('/v1/locations').send(body).expect(201);
    return res.body as LocationBody;
  };

  const list = (query = ''): request.Test =>
    request(app.getHttpServer()).get(`/v1/locations${query}`);

  const names = (res: request.Response): string[] =>
    (res.body as { data: LocationBody[] }).data.map((location) => location.name);

  describe('listing', () => {
    it('answers an empty catalog with an empty page', async () => {
      const res = await list().expect(200);

      expect(res.body).toEqual({
        data: [],
        meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
      });
    });

    it('lists newest first, with the public representation only', async () => {
      const created = await create(park);
      await create(peak);

      const res = await list()
        .expect(200)
        .expect('Content-Type', /application\/json/);

      expect(names(res)).toEqual(['Pico do Jaraguá', 'Parque Ibirapuera']);
      expect((res.body as { data: unknown[] }).data[1]).toEqual(created);
      expect(JSON.stringify(res.body)).not.toMatch(/_id|version|nameNormalized|"type":"Point"/);
    });

    it('breaks createdAt ties by id, so the order never changes between requests', async () => {
      const first = await create(park);
      clock.advance(-ONE_HOUR);
      const second = await create(peak);
      const expected = [first, second]
        .map((location) => location.id)
        .sort()
        .reverse();

      const res = await list().expect(200);

      expect((res.body as { data: LocationBody[] }).data.map((location) => location.id)).toEqual(
        expected,
      );
    });

    it('paginates with page and limit', async () => {
      await create(park);
      await create(peak);
      await create(lake);

      const res = await list('?page=2&limit=2').expect(200);

      expect(names(res)).toEqual(['Parque Ibirapuera']);
      expect(res.body).toMatchObject({ meta: { page: 2, limit: 2, total: 3, totalPages: 2 } });
    });

    it('answers a page past the last one with no data and the real total', async () => {
      await create(park);

      const res = await list('?page=9').expect(200);

      expect(res.body).toEqual({ data: [], meta: { page: 9, limit: 20, total: 1, totalPages: 1 } });
    });
  });

  describe('filters', () => {
    beforeEach(async () => {
      await create(park);
      await create(peak);
      await create(lake);
    });

    it('filters by category', async () => {
      expect(names(await list('?category=peak').expect(200))).toEqual(['Pico do Jaraguá']);
    });

    it('filters by environment', async () => {
      expect(names(await list('?environment=nature').expect(200))).toEqual([
        'Lago do Taboão',
        'Pico do Jaraguá',
      ]);
    });

    it('combines filters with AND, and total counts only the matches', async () => {
      const res = await list('?environment=nature&category=lake').expect(200);

      expect(names(res)).toEqual(['Lago do Taboão']);
      expect(res.body).toMatchObject({ meta: { total: 1, totalPages: 1 } });
    });

    it('searches part of the name ignoring case, accents and punctuation', async () => {
      const res = await list(`?q=${encodeURIComponent('JARAGUÁ!')}`).expect(200);

      expect(names(res)).toEqual(['Pico do Jaraguá']);
    });

    it('treats regex characters in q as text, not as a pattern', async () => {
      const res = await list(`?q=${encodeURIComponent('Ibira.*')}`).expect(200);

      expect(names(res)).toEqual(['Parque Ibirapuera']);
    });
  });

  describe('invalid query', () => {
    const problemFor = async (query: string): Promise<unknown> => {
      const res = await list(query)
        .expect(400)
        .expect('Content-Type', /application\/problem\+json/);
      return res.body;
    };

    it.each([
      ['?limit=101', { parameter: 'limit', detail: 'must be between 1 and 100', max: 100 }],
      ['?limit=0', { parameter: 'limit', detail: 'must be between 1 and 100', min: 1 }],
      ['?page=0', { parameter: 'page', detail: 'must be >= 1', min: 1 }],
      ['?page=abc', { parameter: 'page', detail: 'must be a number' }],
      ['?page=1.5', { parameter: 'page', detail: 'must be an integer' }],
      ['?q=', { parameter: 'q', detail: 'must be between 1 and 50 characters', min: 1 }],
      [
        `?q=${'a'.repeat(51)}`,
        { parameter: 'q', detail: 'must be between 1 and 50 characters', max: 50 },
      ],
      [
        '?category=mall',
        { parameter: 'category', detail: expect.stringMatching(/^must be one of: trail, /) },
      ],
      ['?sort=name', { parameter: 'sort', detail: 'Unknown field.' }],
    ])('rejects %s', async (query, error) => {
      expect(await problemFor(query)).toMatchObject({
        type: 'about:blank',
        status: 400,
        errors: [error],
      });
    });
  });

  describe('GET /v1/locations/:id', () => {
    it('answers 200 with the location and its version as a strong ETag', async () => {
      const created = await create(park);

      const res = await request(app.getHttpServer())
        .get(`/v1/locations/${created.id}`)
        .expect(200)
        .expect('ETag', '"1"');

      expect(res.body).toEqual(created);
    });

    it('finds the location by its id in uppercase, as UUIDs ignore case', async () => {
      const created = await create(park);

      await request(app.getHttpServer())
        .get(`/v1/locations/${created.id.toUpperCase()}`)
        .expect(200);
    });

    it('rejects a malformed id with 400 before touching the database', async () => {
      const res = await request(app.getHttpServer()).get('/v1/locations/not-a-uuid').expect(400);

      expect(res.body).toMatchObject({
        status: 400,
        errors: [{ parameter: 'id', detail: 'must be a valid UUID' }],
      });
    });

    it('answers 404 as a generic problem when no location has the id', async () => {
      const id = '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f';

      const res = await request(app.getHttpServer())
        .get(`/v1/locations/${id}`)
        .expect(404)
        .expect('Content-Type', /application\/problem\+json/);

      expect(res.body).toEqual({
        type: 'about:blank',
        title: 'Not Found',
        status: 404,
        detail: `Location ${id} was not found.`,
        instance: res.headers['x-request-id'],
      });
    });

    it('answers methods that are not available yet with 405 and Allow', async () => {
      const res = await request(app.getHttpServer())
        .put('/v1/locations/3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f')
        .send({})
        .expect(405);

      expect(res.headers.allow).toBe('DELETE, GET, HEAD, PATCH');
    });
  });
});
