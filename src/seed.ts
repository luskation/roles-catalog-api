import 'reflect-metadata';
import { Logger as NestLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { CreateLocation } from './locations/application/create-location.use-case';
import { SAMPLE_LOCATIONS } from './seed/sample-locations';
import { seedLocations } from './seed/seed-locations';

// Popula o catálogo com locais de exemplo usando o MongoDB do .env. Uso: npm run seed
async function seed(): Promise<void> {
  // Contexto sem servidor HTTP: só os módulos e a conexão com o banco.
  const app = await NestFactory.createApplicationContext(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  const logger = new NestLogger('Seed');

  try {
    const { created, skipped } = await seedLocations(app.get(CreateLocation), SAMPLE_LOCATIONS);

    for (const name of created) logger.log(`Created "${name}".`);
    for (const name of skipped) logger.log(`Skipped "${name}": already in the catalog.`);
    logger.log(`${String(created.length)} created, ${String(skipped.length)} already present.`);
  } finally {
    await app.close();
  }
}

seed().catch((error: unknown) => {
  process.stderr.write(`Seed failed: ${String(error)}\n`);
  process.exitCode = 1;
});
