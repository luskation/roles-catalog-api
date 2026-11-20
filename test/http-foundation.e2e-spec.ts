import { Body, Controller, Get, Post, Query, type INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { createZodDto } from 'nestjs-zod';
import request from 'supertest';
import { z } from 'zod';
import { validateEnv } from '../src/shared/config/validate-env';
import { DomainError } from '../src/shared/domain/domain-error';
import { DOMAIN_ERROR_MAPPINGS } from '../src/shared/http/domain-error-mappings';
import { HttpModule } from '../src/shared/http/http.module';
import { setupApp } from '../src/shared/http/setup-app';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

class CreateThingDto extends createZodDto(
  z
    .object({
      name: z.string().min(3),
      size: z.object({ count: z.number().int().max(5) }).strict(),
    })
    .strict(),
) {}

class ListThingsDto extends createZodDto(
  z.object({ limit: z.coerce.number().int().min(1).max(100).default(20) }).strict(),
) {}

class ThingConflictError extends DomainError {
  readonly code = 'thing-conflict';

  constructor() {
    super('A thing with this name already exists.', { conflictingThingId: 'thing-1' });
  }
}

class UnmappedError extends DomainError {
  readonly code = 'not-in-the-map';

  constructor() {
    super('Nobody mapped me.');
  }
}

@Controller('things')
class ThingsController {
  @Get()
  list(@Query() query: ListThingsDto): ListThingsDto {
    return query;
  }

  @Post()
  create(@Body() body: CreateThingDto): CreateThingDto {
    return body;
  }

  @Get('conflict')
  conflict(): never {
    throw new ThingConflictError();
  }

  @Get('unmapped')
  unmapped(): never {
    throw new UnmappedError();
  }

  @Get('crash')
  crash(): never {
    throw new Error('connection string mongodb://user:secret@db leaked');
  }
}

async function createApp(env: Record<string, string> = {}): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        validate: () =>
          validateEnv({
            MONGODB_URI: 'mongodb://localhost:27017',
            MONGODB_DB: 'unused',
            LOG_LEVEL: 'silent',
            ...env,
          }),
      }),
      HttpModule,
    ],
    controllers: [ThingsController],
  })
    .overrideProvider(DOMAIN_ERROR_MAPPINGS)
    .useValue({ 'thing-conflict': { status: 409, title: 'Thing already exists' } })
    .compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
    // O filtro loga todo 500 de propósito; desliga o logger para a saída do teste ficar legível.
    logger: false,
  });
  setupApp(app);
  return app.init();
}

describe('HTTP foundation (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const http = (): ReturnType<typeof request> => request(app.getHttpServer());

  describe('request id', () => {
    it('generates a UUID when the client sends none', async () => {
      const res = await http().get('/v1/things').expect(200);

      expect(res.headers['x-request-id']).toMatch(UUID);
    });

    it('reuses a valid client UUID', async () => {
      const id = '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f';

      const res = await http().get('/v1/things').set('X-Request-Id', id).expect(200);

      expect(res.headers['x-request-id']).toBe(id);
    });

    it('replaces an invalid client value', async () => {
      const res = await http().get('/v1/things').set('X-Request-Id', 'not-a-uuid<script>');

      expect(res.headers['x-request-id']).toMatch(UUID);
    });

    it('uses the request id as the problem instance', async () => {
      const res = await http().get('/v1/nowhere').expect(404);

      expect(res.body).toMatchObject({ instance: res.headers['x-request-id'] });
    });
  });

  describe('problem details', () => {
    it('answers unknown routes with a generic 404', async () => {
      const res = await http().get('/v1/nowhere').expect(404);

      expect(res.headers['content-type']).toBe('application/problem+json; charset=utf-8');
      expect(res.body).toMatchObject({ type: 'about:blank', title: 'Not Found', status: 404 });
    });

    it('answers a wrong method on an existing route with 405 and Allow', async () => {
      const res = await http().put('/v1/things').send({}).expect(405);

      expect(res.headers.allow).toBe('GET, HEAD, POST');
      expect(res.body).toMatchObject({ type: 'about:blank', status: 405 });
    });

    it('maps a domain error to its status, type and extension members', async () => {
      const res = await http().get('/v1/things/conflict').expect(409);

      expect(res.body).toEqual({
        type: 'https://github.com/luskation/roles-catalog-api/blob/main/docs/errors.md#thing-conflict',
        title: 'Thing already exists',
        status: 409,
        detail: 'A thing with this name already exists.',
        instance: res.headers['x-request-id'],
        conflictingThingId: 'thing-1',
      });
    });

    it('answers an unmapped domain error with a generic 500', async () => {
      const res = await http().get('/v1/things/unmapped').expect(500);

      expect(res.body).toMatchObject({
        type: 'about:blank',
        detail: 'An unexpected error occurred.',
      });
    });

    it('never exposes the message or stack of an unexpected error', async () => {
      const res = await http().get('/v1/things/crash').expect(500);

      expect(res.body).toEqual({
        type: 'about:blank',
        title: 'Internal Server Error',
        status: 500,
        detail: 'An unexpected error occurred.',
        instance: res.headers['x-request-id'],
      });
      expect(res.text).not.toContain('secret');
    });
  });

  describe('validation', () => {
    it('points at each invalid body field, including unknown ones', async () => {
      const res = await http()
        .post('/v1/things')
        .send({ name: 'ab', size: { count: 9 }, $where: '1' })
        .expect(400);

      expect(res.body).toMatchObject({ type: 'about:blank', status: 400 });
      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          { pointer: '/name', detail: 'must be at least 3 characters', min: 3 },
          { pointer: '/size/count', detail: 'must be <= 5', max: 5 },
          { pointer: '/$where', detail: 'Unknown field.' },
        ]),
      );
    });

    it('names the invalid query parameter with its bounds', async () => {
      const res = await http().get('/v1/things?limit=500').expect(400);

      expect(res.body.errors).toEqual([
        { parameter: 'limit', detail: 'must be between 1 and 100', max: 100 },
      ]);
    });

    it('passes the parsed DTO to the handler', async () => {
      const res = await http().get('/v1/things').expect(200);

      expect(res.body).toEqual({ limit: 20 });
    });
  });

  describe('request body', () => {
    it('rejects malformed JSON without echoing it', async () => {
      const res = await http()
        .post('/v1/things')
        .set('Content-Type', 'application/json')
        .send('{"name": SECRET_PAYLOAD')
        .expect(400);

      expect(res.body).toMatchObject({ detail: 'Request body is not valid JSON.' });
      expect(res.text).not.toContain('SECRET_PAYLOAD');
    });

    it('rejects a body over 10 KB with 413', async () => {
      const res = await http()
        .post('/v1/things')
        .send({ name: 'x'.repeat(11 * 1024) })
        .expect(413);

      expect(res.body).toMatchObject({ type: 'about:blank', status: 413 });
    });

    it('rejects a non-JSON content type with 415', async () => {
      const res = await http()
        .post('/v1/things')
        .set('Content-Type', 'text/plain')
        .send('name=abc')
        .expect(415);

      expect(res.body).toMatchObject({
        status: 415,
        detail: 'Content-Type must be application/json.',
      });
    });

    it('accepts a valid JSON body', async () => {
      const body = { name: 'Parque', size: { count: 2 } };

      await http().post('/v1/things').send(body).expect(201, body);
    });
  });

  describe('security headers and CORS', () => {
    it('sends helmet headers', async () => {
      const res = await http().get('/v1/things');

      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('keeps CORS disabled when no origin is configured', async () => {
      const res = await http().get('/v1/things').set('Origin', 'https://evil.example');

      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('allows configured origins and exposes ETag', async () => {
      const corsApp = await createApp({ CORS_ORIGINS: 'https://roles.example.com' });

      const res = await request(corsApp.getHttpServer())
        .get('/v1/things')
        .set('Origin', 'https://roles.example.com');

      expect(res.headers['access-control-allow-origin']).toBe('https://roles.example.com');
      expect(res.headers['access-control-expose-headers']).toContain('ETag');

      await corsApp.close();
    });
  });

  describe('OpenAPI', () => {
    it('serves Swagger UI at /docs', async () => {
      const res = await http().get('/docs').expect(200);

      expect(res.headers['content-type']).toContain('text/html');
    });

    it('serves the spec at /docs-json with versioned paths', async () => {
      const res = await http().get('/docs-json').expect(200);

      expect(res.body).toMatchObject({ openapi: expect.any(String), info: { title: 'Rolês API' } });
      expect(Object.keys(res.body.paths)).toContain('/v1/things');
    });
  });
});
