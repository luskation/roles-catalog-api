import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import type { Env } from '../config/env.schema';
import { createOpenApiDocument, enableApiVersioning } from './openapi';
import { REQUEST_ID_HEADER, requestIdMiddleware } from './request-id';

// Headers que um cliente de navegador precisa ler numa resposta cross-origin.
const EXPOSED_HEADERS = ['ETag', 'Location', 'Retry-After', REQUEST_ID_HEADER];

function setupOpenApi(app: NestExpressApplication): void {
  SwaggerModule.setup('docs', app, createOpenApiDocument(app), { jsonDocumentUrl: 'docs-json' });
}

export function setupApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  // Primeiro, para toda resposta ter o id, inclusive as recusadas pelo helmet e pelo CORS.
  app.use(requestIdMiddleware);
  app.use(helmet());

  // Express would add a weak ETag (a hash of the body) to every response, errors and lists
  // included, and it never works in If-Match. The only ETag here is the location version.
  app.set('etag', false);

  const origins = config.get('CORS_ORIGINS', { infer: true });
  if (origins.length > 0) {
    app.enableCors({ origin: origins, exposedHeaders: EXPOSED_HEADERS });
  }

  enableApiVersioning(app);
  setupOpenApi(app);
}
