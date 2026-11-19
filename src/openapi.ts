import 'reflect-metadata';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { format, resolveConfig } from 'prettier';
import { createOpenApiDocument, enableApiVersioning } from './shared/http/openapi';

// Gera o openapi.json sem banco e sem subir servidor. Uso: node dist/openapi.js [arquivo]
const DEFAULT_OUTPUT = 'openapi.json';
const PLACEHOLDER_ENV = {
  MONGODB_URI: 'mongodb://openapi.invalid',
  MONGODB_DB: 'openapi',
  CORS_ORIGINS: '',
};

async function generate(output: string): Promise<void> {
  Object.assign(process.env, PLACEHOLDER_ENV);
  // Import dinâmico: precisa rodar depois de ajustar o process.env.
  const { AppModule } = await import('./app.module.js');

  // preview: registra módulos e rotas sem instanciar providers, então nenhuma conexão com o Mongo é aberta.
  const app = await NestFactory.create(AppModule, { preview: true, logger: false });
  enableApiVersioning(app);
  const document = createOpenApiDocument(app);
  await app.close();
  const prettierConfig = await resolveConfig(resolve(DEFAULT_OUTPUT));
  const content = await format(JSON.stringify(document), { ...prettierConfig, parser: 'json' });
  await writeFile(output, content, 'utf8');
}

generate(resolve(process.argv[2] ?? DEFAULT_OUTPUT)).catch((error: unknown) => {
  process.stderr.write(`Failed to generate the OpenAPI spec: ${String(error)}\n`);
  process.exitCode = 1;
});
