import { type INestApplicationContext } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Db, MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { DatabaseModule } from './database.module';

// A primeira execução baixa o binário do mongod para o SO atual.
jest.setTimeout(120_000);

async function createContext(env: Record<string, string>): Promise<INestApplicationContext> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [() => env] }),
      DatabaseModule,
    ],
  }).compile();

  return moduleRef.createNestApplication().init();
}

describe('DatabaseModule', () => {
  let mongo: MongoMemoryServer;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
  });

  afterAll(async () => {
    await mongo.stop();
  });

  it('provides a connected client and the configured database', async () => {
    const app = await createContext({ MONGODB_URI: mongo.getUri(), MONGODB_DB: 'roles_test' });

    const db = app.get(Db);
    await expect(db.command({ ping: 1 })).resolves.toMatchObject({ ok: 1 });
    expect(db.databaseName).toBe('roles_test');

    await app.close();
  });

  it('closes the client on application shutdown', async () => {
    const app = await createContext({ MONGODB_URI: mongo.getUri(), MONGODB_DB: 'roles_test' });
    const close = jest.spyOn(app.get(MongoClient), 'close');

    await app.close();

    expect(close).toHaveBeenCalledTimes(1);
  });

  it('fails the boot when the server is unreachable', async () => {
    await expect(
      createContext({ MONGODB_URI: 'mongodb://127.0.0.1:1', MONGODB_DB: 'roles_test' }),
    ).rejects.toThrow();
  });
});
