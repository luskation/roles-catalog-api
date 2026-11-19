import { type Db, MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import * as os from 'node:os';
import { Location } from '../domain/location';
import { LOCATIONS_COLLECTION, type LocationDocument } from './location.document';
import { MongoLocationRepository } from './mongo-location.repository';

// A primeira execução baixa o binário do mongod.
jest.setTimeout(120_000);

describe('MongoLocationRepository', () => {
  let mongo: MongoMemoryServer;
  let client: MongoClient;
  let db: Db;
  let repository: MongoLocationRepository;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    // Mesmo ajuste do DatabaseModule: sem ele o driver falha ao carregar o `os` dentro do Jest.
    client = await MongoClient.connect(mongo.getUri(), { runtimeAdapters: { os } });
    db = client.db('roles_test');
    repository = new MongoLocationRepository(db);
    await repository.onModuleInit();
  });

  afterAll(async () => {
    await client.close();
    await mongo.stop();
  });

  it('creates the 2dsphere index on startup, idempotently', async () => {
    await repository.onModuleInit();

    const indexes = await db.collection(LOCATIONS_COLLECTION).indexes();

    expect(indexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'location_2dsphere', key: { location: '2dsphere' } }),
      ]),
    );
  });

  it('inserts the location as a GeoJSON document that geo queries can find', async () => {
    const location = Location.create(
      {
        name: 'Parque Ibirapuera',
        description: 'Maior parque urbano de São Paulo, com lagos e ciclovia.',
        category: 'park',
        environment: 'urban',
        coordinates: { lat: -23.5874, lon: -46.6576 },
      },
      new Date('2026-11-19T15:00:00.000Z'),
    );

    await repository.insert(location);

    const collection = db.collection<LocationDocument>(LOCATIONS_COLLECTION);
    const nearby = await collection
      .find({
        location: {
          $nearSphere: {
            $geometry: { type: 'Point', coordinates: [-46.658, -23.5874] },
            $maxDistance: 100,
          },
        },
      })
      .toArray();

    expect(nearby.map((document) => document._id)).toEqual([location.id]);
    expect(nearby[0]).toMatchObject({ version: 1, lastEditedAt: null });
  });
});
