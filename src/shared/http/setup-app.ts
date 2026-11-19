import { VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import type { Env } from '../config/env.schema';
import { REQUEST_ID_HEADER, requestIdMiddleware } from './request-id';

// Headers que um cliente de navegador precisa ler numa resposta cross-origin.
const EXPOSED_HEADERS = ['ETag', 'Location', 'Retry-After', REQUEST_ID_HEADER];

function setupOpenApi(app: NestExpressApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Rolês API')
    .setDescription('Catalog of nature-oriented locations, with weather forecasts from Open-Meteo.')
    .setVersion('1.0.0')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, cleanupOpenApiDoc(document), { jsonDocumentUrl: 'docs-json' });
}

export function setupApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  // Primeiro, para toda resposta ter o id, inclusive as recusadas pelo helmet e pelo CORS.
  app.use(requestIdMiddleware);
  app.use(helmet());

  const origins = config.get('CORS_ORIGINS', { infer: true });
  if (origins.length > 0) {
    app.enableCors({ origin: origins, exposedHeaders: EXPOSED_HEADERS });
  }

  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  setupOpenApi(app);
}
