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

// Horários de parede em São Paulo (UTC-3).
const SP = (wallClock: string): string => new Date(`${wallClock}-03:00`).toISOString();

const ibirapuera = {
  name: 'Parque Ibirapuera',
  description: 'Maior parque urbano de São Paulo, com lagos, museus e ciclovia.',
  category: 'park',
  environment: 'urban',
  coordinates: { lat: -23.5874, lon: -46.6576 },
};

interface LocationBody {
  id: string;
  description: string;
}

describe('daily edit limit (e2e)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let db: Db;
  const clock = new FakeClock(SP('2026-11-19T10:00:00'));

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    // O ConfigModule do AppModule valida o process.env no boot.
    process.env.MONGODB_URI = mongo.getUri();
    process.env.MONGODB_DB = 'roles_e2e_edit_limit';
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
    clock.set(SP('2026-11-19T10:00:00'));
    const res = await request(app.getHttpServer())
      .post('/v1/locations')
      .send(ibirapuera)
      .expect(201);
    location = res.body as LocationBody;
  });

  const patch = (body: object, ifMatch: string): request.Test =>
    request(app.getHttpServer())
      .patch(`/v1/locations/${location.id}`)
      .set('If-Match', ifMatch)
      .send(body);

  const stored = (): Promise<unknown> =>
    db.collection('locations').findOne({ _id: location.id as never });

  // Primeira edição às 20:00 de São Paulo, que já são 23:00 UTC: a segunda edição às 22:00 cai em outro dia UTC, mas no mesmo dia de São Paulo.
  async function editOnceAt(wallClock: string): Promise<void> {
    clock.set(SP(wallClock));
    await patch({ name: 'Parque do Ibirapuera' }, '"1"').expect(200).expect('ETag', '"2"');
  }

  it('allows the first edit on the day the location was created', async () => {
    await patch({ name: 'Parque do Ibirapuera' }, '"1"').expect(200);
  });

  it('answers 409 with nextEditAllowedAt to a second edit on the same day', async () => {
    await editOnceAt('2026-11-20T20:00:00');
    clock.set(SP('2026-11-20T22:00:00'));

    const res = await patch({ description: 'Parque com lagos, museus e muita sombra.' }, '"2"')
      .expect(409)
      .expect('Content-Type', /application\/problem\+json/);

    expect(res.body).toMatchObject({
      type: expect.stringMatching(/errors\.md#daily-edit-limit-reached$/) as unknown,
      title: 'Daily edit limit reached',
      status: 409,
      detail: `Location ${location.id} was already edited today (America/Sao_Paulo). The next edit is allowed at 2026-11-21T03:00:00.000Z.`,
      nextEditAllowedAt: '2026-11-21T03:00:00.000Z',
    });
    expect(await stored()).toMatchObject({
      version: 2,
      description: ibirapuera.description,
    });
  });

  it('rejects at 23:59 and allows at 00:00 in São Paulo', async () => {
    await editOnceAt('2026-11-20T20:00:00');
    const changes = { description: 'Parque com lagos, museus e muita sombra.' };

    clock.set(SP('2026-11-20T23:59:59.999'));
    await patch(changes, '"2"').expect(409);

    clock.set(SP('2026-11-21T00:00:00'));
    const res = await patch(changes, '"2"').expect(200).expect('ETag', '"3"');

    expect(res.body).toMatchObject({ lastEditedAt: '2026-11-21T03:00:00.000Z' });
  });

  it('answers a no-op edit on a blocked day with 200, without counting it', async () => {
    await editOnceAt('2026-11-20T20:00:00');
    clock.set(SP('2026-11-20T22:00:00'));

    await patch({ name: 'Parque do Ibirapuera' }, '"2"').expect(200).expect('ETag', '"2"');

    expect(await stored()).toMatchObject({
      version: 2,
      lastEditedAt: new Date(SP('2026-11-20T20:00:00')),
    });
  });

  it('checks If-Match before the daily limit', async () => {
    await editOnceAt('2026-11-20T20:00:00');
    clock.set(SP('2026-11-20T22:00:00'));

    await patch({ description: 'Parque com lagos, museus e muita sombra.' }, '"1"').expect(412);
  });

  it('documents both 409 cases of the update in OpenAPI', async () => {
    const res = await request(app.getHttpServer()).get('/docs-json').expect(200);
    const conflict = (
      res.body as {
        paths: Record<
          string,
          Record<
            string,
            { responses: Record<string, { content: Record<string, { examples: object }> }> }
          >
        >;
      }
    ).paths['/v1/locations/{id}']?.patch?.responses['409'];

    expect(Object.keys(conflict?.content['application/problem+json']?.examples ?? {})).toEqual([
      'duplicateLocation',
      'dailyEditLimitReached',
    ]);
  });
});
