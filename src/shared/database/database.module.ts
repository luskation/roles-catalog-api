import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Db, MongoClient } from 'mongodb';
import * as os from 'node:os';
import type { Env } from '../config/env.schema';

// Com o banco fora do ar, o boot falha em 5s em vez dos 30s padrão do driver.
const SERVER_SELECTION_TIMEOUT_MS = 5_000;

@Global()
@Module({
  providers: [
    {
      provide: MongoClient,
      inject: [ConfigService],
      useFactory: async (config: ConfigService<Env, true>): Promise<MongoClient> => {
        const client = new MongoClient(config.get('MONGODB_URI', { infer: true }), {
          appName: 'roles-api',
          serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
          // Sem isso a conexão falha nos testes. O driver tenta carregar o `os` sozinho de um jeito que o Jest não suporta.
          runtimeAdapters: { os },
        });
        await client.connect();
        return client;
      },
    },
    {
      provide: Db,
      inject: [MongoClient, ConfigService],
      useFactory: (client: MongoClient, config: ConfigService<Env, true>): Db =>
        client.db(config.get('MONGODB_DB', { infer: true })),
    },
  ],
  exports: [MongoClient, Db],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(MongoClient) private readonly client: MongoClient) {}

  async onApplicationShutdown(): Promise<void> {
    await this.client.close();
  }
}
