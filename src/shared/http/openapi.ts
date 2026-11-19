import { type INestApplication, VersioningType } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { cleanupOpenApiDoc } from 'nestjs-zod';

export function enableApiVersioning(app: INestApplication): void {
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
}

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Rolês API')
    .setDescription('Catalog of nature-oriented locations, with weather forecasts from Open-Meteo.')
    .setVersion('1.0.0')
    .build();

  return cleanupOpenApiDoc(SwaggerModule.createDocument(app, config));
}
