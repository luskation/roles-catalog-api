import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import type * as AppModuleFile from '../src/app.module';
import { Clock } from '../src/shared/domain/clock';
import { setupApp } from '../src/shared/http/setup-app';
import { WeatherProvider } from '../src/weather/application/weather-provider';
import { FakeClock } from './support/fake-clock';
import { FakeWeatherProvider, SAMPLE_FORECAST } from './support/fake-weather-provider';

// A primeira execução baixa o binário do mongod.
jest.setTimeout(120_000);

// Horários de parede em São Paulo (UTC-3).
const SP = (wallClock: string): string => new Date(`${wallClock}-03:00`).toISOString();

const EARTH_RADIUS_METERS = 6_378_100;

const parque = {
  name: 'Parque Ibirapuera',
  description: 'Maior parque urbano de São Paulo, com lagos, museus e ciclovia.',
  category: 'park',
  environment: 'urban',
  coordinates: { lat: -23.5874, lon: -46.6576 },
};

// O mesmo parque, 40 m ao norte.
const parqueDoBruno = {
  ...parque,
  name: 'Parque do Ibirapuera',
  description: 'Parque grande com lago, perto do museu.',
  coordinates: {
    lat: parque.coordinates.lat + (40 / EARTH_RADIUS_METERS) * (180 / Math.PI),
    lon: parque.coordinates.lon,
  },
};

interface LocationBody {
  id: string;
  name: string;
  description: string;
}

// Cenário da seção 2.5 do escopo, de ponta a ponta e na ordem em que acontece. Cada passo usa só o que a API devolveu antes, como um cliente de verdade faria.
describe('Narrative scenario: Ana, Bruno and Carla (e2e)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  const clock = new FakeClock(SP('2026-11-19T10:00:00'));
  const weather = new FakeWeatherProvider();

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    // O ConfigModule do AppModule valida o process.env no boot.
    process.env.MONGODB_URI = mongo.getUri();
    process.env.MONGODB_DB = 'roles_e2e_narrative';
    process.env.LOG_LEVEL = 'silent';

    // Import tardio: o ConfigModule.forRoot() valida o ambiente quando o AppModule é carregado.
    const { AppModule } = jest.requireActual<typeof AppModuleFile>('../src/app.module');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(clock)
      .overrideProvider(WeatherProvider)
      .useValue(weather)
      .compile();

    const nestApp = moduleRef.createNestApplication<NestExpressApplication>({
      bodyParser: false,
      logger: false,
    });
    setupApp(nestApp);
    app = await nestApp.init();
  });

  afterAll(async () => {
    // Se o boot falhar, app fica undefined e o Mongo ainda precisa ser desligado.
    await (app as INestApplication | undefined)?.close();
    await mongo.stop();
  });

  const http = (): ReturnType<typeof request> => request(app.getHttpServer());

  it('runs the full cycle of a location, from creation to deletion', async () => {
    // 1. Quinta, 10:00: Ana não acha o parque do bairro e o cadastra. Ele já aparece para todos (RN-01).
    const created = await http()
      .post('/v1/locations')
      .send(parque)
      .expect(201)
      .expect('ETag', '"1"');
    const ana = created.body as LocationBody;
    expect(created.headers.location).toBe(`/v1/locations/${ana.id}`);

    // 2. 10:30: Bruno tenta cadastrar o mesmo parque, com nome parecido, 40 m ao lado (RN-03).
    clock.set(SP('2026-11-19T10:30:00'));
    const duplicate = await http().post('/v1/locations').send(parqueDoBruno).expect(409);
    expect(duplicate.body).toMatchObject({
      title: 'Duplicate location',
      conflictingLocationId: ana.id,
      distanceMeters: 40,
    });

    // 3. 11:00: Carla lista os locais, acha o parque e abre a ficha dele (RN-02).
    clock.set(SP('2026-11-19T11:00:00'));
    const list = await http().get('/v1/locations').query({ q: 'ibirapuera' }).expect(200);
    expect(list.body).toMatchObject({
      data: [{ id: ana.id, name: parque.name }],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    const card = await http().get(`/v1/locations/${ana.id}`).expect(200).expect('ETag', '"1"');
    expect(card.body).toMatchObject({ id: ana.id, description: parque.description });

    // 4. 14:00: Ana corrige a descrição (RN-04). Às 18:00 tenta outra edição e o limite diário barra (RN-05).
    clock.set(SP('2026-11-19T14:00:00'));
    const fixedDescription =
      'Maior parque urbano de São Paulo, com lagos, museus, ciclovia e planetário.';
    const edited = await http()
      .patch(`/v1/locations/${ana.id}`)
      .set('If-Match', '"1"')
      .send({ description: fixedDescription })
      .expect(200)
      .expect('ETag', '"2"');
    expect(edited.body).toMatchObject({ description: fixedDescription });

    clock.set(SP('2026-11-19T18:00:00'));
    const secondEdit = await http()
      .patch(`/v1/locations/${ana.id}`)
      .set('If-Match', '"2"')
      .send({ name: 'Parque Ibirapuera (Vila Mariana)' })
      .expect(409);
    // O dia de São Paulo vira à meia-noite local, 03:00 UTC.
    expect(secondEdit.body).toMatchObject({
      title: 'Daily edit limit reached',
      nextEditAllowedAt: '2026-11-20T03:00:00.000Z',
    });

    // 5. Sábado, 08:00: antes de sair, Ana consulta a previsão do parque (RN-07).
    clock.set(SP('2026-11-21T08:00:00'));
    const forecast = await http().get(`/v1/locations/${ana.id}/forecast`).expect(200);
    expect(forecast.body).toMatchObject({
      locationId: ana.id,
      days: SAMPLE_FORECAST.days,
      attribution: { provider: 'Open-Meteo', license: 'CC BY 4.0' },
    });
    expect(weather.requested).toEqual([parque.coordinates]);

    // 6. Meses depois o parque fecha de vez, e Ana o exclui com o ETag da última leitura (RN-06).
    clock.set(SP('2027-03-02T09:00:00'));
    const latest = await http().get(`/v1/locations/${ana.id}`).expect(200);
    await http()
      .delete(`/v1/locations/${ana.id}`)
      .set('If-Match', String(latest.headers.etag))
      .expect(204);

    await http().get(`/v1/locations/${ana.id}`).expect(404);
    await http().get(`/v1/locations/${ana.id}/forecast`).expect(404);
    const empty = await http().get('/v1/locations').expect(200);
    expect(empty.body).toMatchObject({ data: [], meta: { total: 0 } });
  });
});
