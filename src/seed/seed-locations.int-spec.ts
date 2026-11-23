import { type Db, MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import * as os from 'node:os';
import { SystemClock } from '../shared/domain/clock';
import { KeyedLock } from '../shared/concurrency/keyed-lock';
import { CreateLocation } from '../locations/application/create-location.use-case';
import { DuplicateGuard } from '../locations/application/duplicate-guard';
import { LOCATIONS_COLLECTION } from '../locations/infrastructure/location.document';
import { MongoLocationRepository } from '../locations/infrastructure/mongo-location.repository';
import { SAMPLE_LOCATIONS } from './sample-locations';
import { seedLocations } from './seed-locations';

// A primeira execução baixa o binário do mongod.
jest.setTimeout(120_000);

// Depende do $nearSphere achar o local já salvo, então é bom conferir no Mongo de verdade.
describe('seedLocations on MongoDB', () => {
  let mongo: MongoMemoryServer;
  let client: MongoClient;
  let db: Db;
  let createLocation: CreateLocation;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    // Mesmo ajuste do DatabaseModule: sem ele o driver falha ao carregar o `os` dentro do Jest.
    client = await MongoClient.connect(mongo.getUri(), { runtimeAdapters: { os } });
    db = client.db('roles_test_seed');
    const repository = new MongoLocationRepository(db);
    await repository.onModuleInit();
    createLocation = new CreateLocation(
      repository,
      new SystemClock(),
      new DuplicateGuard(repository, new KeyedLock(), 100),
    );
  });

  afterAll(async () => {
    await client.close();
    await mongo.stop();
  });

  it('inserts the samples once, however many times it runs', async () => {
    const first = await seedLocations(createLocation, SAMPLE_LOCATIONS);
    const second = await seedLocations(createLocation, SAMPLE_LOCATIONS);

    expect(first.created).toHaveLength(SAMPLE_LOCATIONS.length);
    expect(second).toEqual({ created: [], skipped: SAMPLE_LOCATIONS.map(({ name }) => name) });
    expect(await db.collection(LOCATIONS_COLLECTION).countDocuments()).toBe(
      SAMPLE_LOCATIONS.length,
    );
  });
});
