import { type Db, MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import * as os from 'node:os';
import { Coordinates } from '../domain/coordinates';
import { type CreateLocationProps, Location } from '../domain/location';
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

  beforeEach(async () => {
    await db.collection(LOCATIONS_COLLECTION).deleteMany({});
  });

  const park: CreateLocationProps = {
    name: 'Parque Ibirapuera',
    description: 'Maior parque urbano de São Paulo, com lagos e ciclovia.',
    category: 'park',
    environment: 'urban',
    coordinates: { lat: -23.5874, lon: -46.6576 },
  };

  const save = async (props: CreateLocationProps, createdAt: string): Promise<Location> => {
    const location = Location.create(props, new Date(createdAt));
    await repository.insert(location);
    return location;
  };

  it('creates the 2dsphere index on startup, idempotently', async () => {
    await repository.onModuleInit();

    const indexes = await db.collection(LOCATIONS_COLLECTION).indexes();

    expect(indexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'location_2dsphere', key: { location: '2dsphere' } }),
        expect.objectContaining({ name: 'createdAt_-1__id_-1', key: { createdAt: -1, _id: -1 } }),
        expect.objectContaining({
          name: 'category_1_location_2dsphere',
          key: { category: 1, location: '2dsphere' },
        }),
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

  describe('update', () => {
    const later = new Date('2026-11-20T15:00:00.000Z');

    it('replaces the location when the stored version is the expected one', async () => {
      const location = await save(park, '2026-11-19T15:00:00.000Z');
      const updated = location.update({ name: 'Parque do Ibirapuera' }, later);

      await expect(repository.update(updated, location.version)).resolves.toBe(true);
      await expect(repository.findById(location.id)).resolves.toEqual(updated);
    });

    it('keeps the normalized name in sync with the new name', async () => {
      const location = await save(park, '2026-11-19T15:00:00.000Z');

      await repository.update(location.update({ name: 'Parque Villa-Lobos' }, later), 1);

      const document = await db
        .collection<LocationDocument>(LOCATIONS_COLLECTION)
        .findOne({ _id: location.id });
      expect(document).toMatchObject({ nameNormalized: 'parque villa lobos', version: 2 });
    });

    it('writes nothing when another edit changed the version first', async () => {
      const location = await save(park, '2026-11-19T15:00:00.000Z');
      const first = location.update({ name: 'Parque do Ibirapuera' }, later);
      const second = location.update({ name: 'Parque Ibirapuera Novo' }, later);
      await repository.update(first, location.version);

      await expect(repository.update(second, location.version)).resolves.toBe(false);
      await expect(repository.findById(location.id)).resolves.toEqual(first);
    });

    it('writes nothing when the location no longer exists', async () => {
      const location = Location.create(park, new Date('2026-11-19T15:00:00.000Z'));

      await expect(
        repository.update(location.update({ name: 'Parque do Ibirapuera' }, later), 1),
      ).resolves.toBe(false);
      await expect(repository.findById(location.id)).resolves.toBeNull();
    });
  });

  describe('delete', () => {
    it('removes the document when the stored version is the expected one', async () => {
      const location = await save(park, '2026-11-19T15:00:00.000Z');

      await expect(repository.delete(location.id, location.version)).resolves.toBe(true);
      await expect(
        db.collection(LOCATIONS_COLLECTION).countDocuments({ _id: location.id as never }),
      ).resolves.toBe(0);
    });

    it('removes nothing when an edit changed the version first', async () => {
      const location = await save(park, '2026-11-19T15:00:00.000Z');
      const updated = location.update(
        { name: 'Parque do Ibirapuera' },
        new Date('2026-11-20T15:00:00.000Z'),
      );
      await repository.update(updated, location.version);

      await expect(repository.delete(location.id, location.version)).resolves.toBe(false);
      await expect(repository.findById(location.id)).resolves.toEqual(updated);
    });

    it('removes nothing when the location no longer exists', async () => {
      await expect(repository.delete('3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f', 1)).resolves.toBe(
        false,
      );
    });
  });

  describe('findById', () => {
    it('rebuilds the stored location', async () => {
      const location = await save(park, '2026-11-19T15:00:00.000Z');

      await expect(repository.findById(location.id)).resolves.toEqual(location);
    });

    it('returns null when no location has the id', async () => {
      await expect(repository.findById('3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f')).resolves.toBeNull();
    });
  });

  describe('findPage', () => {
    const all = { page: 1, limit: 20 };

    it('orders by createdAt desc, then by id desc on ties', async () => {
      const older = await save(park, '2026-11-19T10:00:00.000Z');
      const tiedA = await save({ ...park, name: 'Parque Villa-Lobos' }, '2026-11-19T11:00:00.000Z');
      const tiedB = await save({ ...park, name: 'Parque do Carmo' }, '2026-11-19T11:00:00.000Z');
      const [firstTied, secondTied] = tiedA.id > tiedB.id ? [tiedA, tiedB] : [tiedB, tiedA];

      const { items } = await repository.findPage({}, all);

      expect(items.map((location) => location.id)).toEqual([firstTied.id, secondTied.id, older.id]);
    });

    it('slices the requested page and counts every match', async () => {
      const hours = ['10', '11', '12', '13', '14'];
      const saved: Location[] = [];
      for (const [index, hour] of hours.entries()) {
        saved.push(
          await save({ ...park, name: `Parque ${String(index)}` }, `2026-11-19T${hour}:00:00.000Z`),
        );
      }

      const { items, total } = await repository.findPage({}, { page: 2, limit: 2 });

      expect(total).toBe(5);
      expect(items.map((location) => location.id)).toEqual([saved[2]?.id, saved[1]?.id]);
    });

    it('returns no items past the last page, keeping the total', async () => {
      await save(park, '2026-11-19T10:00:00.000Z');

      await expect(repository.findPage({}, { page: 3, limit: 20 })).resolves.toEqual({
        items: [],
        total: 1,
      });
    });

    it('filters by category and environment', async () => {
      await save(park, '2026-11-19T10:00:00.000Z');
      const lake = await save(
        { ...park, name: 'Lago do Ibirapuera', category: 'lake', environment: 'nature' },
        '2026-11-19T11:00:00.000Z',
      );

      const byCategory = await repository.findPage({ category: 'lake' }, all);
      const byEnvironment = await repository.findPage({ environment: 'nature' }, all);

      expect(byCategory.items.map((location) => location.id)).toEqual([lake.id]);
      expect(byEnvironment.items.map((location) => location.id)).toEqual([lake.id]);
    });

    it('matches part of the normalized name', async () => {
      const location = await save(park, '2026-11-19T10:00:00.000Z');
      await save({ ...park, name: 'Parque Villa-Lobos' }, '2026-11-19T11:00:00.000Z');

      const { items, total } = await repository.findPage({ nameContains: 'ibira' }, all);

      expect(total).toBe(1);
      expect(items.map((found) => found.id)).toEqual([location.id]);
    });

    it('treats regex characters in the search term as plain text', async () => {
      await save(park, '2026-11-19T10:00:00.000Z');

      await expect(repository.findPage({ nameContains: '.*' }, all)).resolves.toEqual({
        items: [],
        total: 0,
      });
    });
  });

  describe('findNearby', () => {
    const origin = Coordinates.create(park.coordinates);
    // Desloca para o norte em metros, no raio que o MongoDB usa.
    const north = (meters: number): { lat: number; lon: number } => ({
      lat: park.coordinates.lat + (meters / 6_378_100) * (180 / Math.PI),
      lon: park.coordinates.lon,
    });
    const ids = (locations: Location[]): string[] => locations.map((location) => location.id);

    it('finds locations of the category within the radius, nearest first', async () => {
      const far = await save({ ...park, coordinates: north(90) }, '2026-11-19T10:00:00.000Z');
      const near = await save({ ...park, coordinates: north(40) }, '2026-11-19T11:00:00.000Z');

      expect(ids(await repository.findNearby('park', origin, 100))).toEqual([near.id, far.id]);
    });

    it('includes a location at exactly the radius', async () => {
      const edge = await save({ ...park, coordinates: north(100) }, '2026-11-19T10:00:00.000Z');

      expect(ids(await repository.findNearby('park', origin, 100))).toEqual([edge.id]);
    });

    it('leaves out locations clearly beyond the radius', async () => {
      await save({ ...park, coordinates: north(150) }, '2026-11-19T10:00:00.000Z');

      await expect(repository.findNearby('park', origin, 100)).resolves.toEqual([]);
    });

    it('leaves out other categories at the same point', async () => {
      await save(
        { ...park, name: 'Lago do Ibirapuera', category: 'lake', environment: 'nature' },
        '2026-11-19T10:00:00.000Z',
      );

      await expect(repository.findNearby('park', origin, 100)).resolves.toEqual([]);
    });
  });
});
