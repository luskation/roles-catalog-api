import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import type * as AppModuleFile from '../src/app.module';
import { RATE_LIMITS } from '../src/shared/http/rate-limit';
import { setupApp } from '../src/shared/http/setup-app';
import { WeatherProvider } from '../src/weather/application/weather-provider';
import { FakeWeatherProvider } from './support/fake-weather-provider';

// A primeira execução baixa o binário do mongod.
jest.setTimeout(120_000);

const ibirapuera = {
  name: 'Parque Ibirapuera',
  description: 'Maior parque urbano de São Paulo, com lagos, museus e ciclovia.',
  category: 'park',
  environment: 'urban',
  coordinates: { lat: -23.5874, lon: -46.6576 },
};

type Send = () => request.Test;

// Cada teste gasta o limite de uma rota diferente: a contagem é por rota e a janela (1 min) dura a suíte inteira, então nenhum teste pode depender de uma rota que outro já esgotou.
describe('Rate limiting (e2e)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let weather: FakeWeatherProvider;
  let locationId: string;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    // O ConfigModule do AppModule valida o process.env no boot.
    process.env.MONGODB_URI = mongo.getUri();
    process.env.MONGODB_DB = 'roles_e2e_rate_limit';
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

    const res = await request(app.getHttpServer())
      .post('/v1/locations')
      .send(ibirapuera)
      .expect(201);
    locationId = (res.body as { id: string }).id;
  });

  afterAll(async () => {
    // Se o boot falhar, app fica undefined e o Mongo ainda precisa ser desligado.
    await (app as INestApplication | undefined)?.close();
    await mongo.stop();
  });

  const http = (): ReturnType<typeof request> => request(app.getHttpServer());

  // Em sequência, para a contagem ser exata.
  async function exhaust(send: Send, limit: number, status: number): Promise<void> {
    for (let i = 0; i < limit; i++) {
      await send().expect(status);
    }
  }

  it('answers 429 problem+json with Retry-After once a client passes the read limit', async () => {
    const list: Send = () => http().get('/v1/locations');
    await exhaust(list, RATE_LIMITS.read, 200);

    const res = await list()
      .expect(429)
      .expect('Content-Type', /application\/problem\+json/);

    const retryAfter = Number(res.headers['retry-after']);
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(60);
    expect(res.body).toEqual({
      type: 'about:blank',
      title: 'Too Many Requests',
      status: 429,
      detail: `This operation allows ${String(RATE_LIMITS.read)} requests per minute per client. Try again later.`,
      retryAfterSeconds: retryAfter,
      instance: res.headers['x-request-id'],
    });
  });

  it('counts each route on its own', async () => {
    // A listagem já foi esgotada no teste anterior; a leitura por id tem a sua própria cota.
    await http().get(`/v1/locations/${locationId}`).expect(200);
  });

  it('applies the stricter write limit, counting rejected requests too', async () => {
    // Sem If-Match a exclusão é recusada (428), mas a requisição conta do mesmo jeito.
    const remove: Send = () => http().delete(`/v1/locations/${locationId}`);
    await exhaust(remove, RATE_LIMITS.write, 428);

    const res = await remove().expect(429);

    expect(res.body).toMatchObject({ status: 429, retryAfterSeconds: expect.any(Number) });
  });

  it('applies the stricter forecast limit without calling the provider past it', async () => {
    const forecast: Send = () => http().get(`/v1/locations/${locationId}/forecast`);
    await exhaust(forecast, RATE_LIMITS.forecast, 200);

    await forecast().expect(429).expect('Retry-After', /^\d+$/);

    expect(weather.requested).toHaveLength(RATE_LIMITS.forecast);
  });

  it('documents 429 with Retry-After on every operation', async () => {
    const res = await http().get('/docs-json').expect(200);
    const operations = Object.values(
      (
        res.body as {
          paths: Record<
            string,
            Record<string, { responses: Record<string, { headers?: Record<string, unknown> }> }>
          >;
        }
      ).paths,
    ).flatMap((path) => Object.values(path));

    expect(operations).toHaveLength(6);
    for (const operation of operations) {
      expect(Object.keys(operation.responses['429']?.headers ?? {})).toContain('Retry-After');
    }
  });
});
