import { FakeClock } from '../../../test/support/fake-clock';
import { InMemoryLocationRepository } from '../../../test/support/in-memory-location.repository';
import { KeyedLock } from '../../shared/concurrency/keyed-lock';
import { IncompatibleEnvironmentError } from '../domain/category';
import { DuplicateLocationError } from '../domain/duplicate-detection';
import type { CreateLocationProps } from '../domain/location';
import { CreateLocation } from './create-location.use-case';
import { DuplicateGuard } from './duplicate-guard';

const RADIUS_METERS = 100;

// Desloca para o norte em metros, no raio que o Coordinates.distanceTo usa.
const north = (meters: number): { lat: number; lon: number } => ({
  lat: -23.5874 + (meters / 6_378_100) * (180 / Math.PI),
  lon: -46.6576,
});

const input: CreateLocationProps = {
  name: 'Parque Ibirapuera',
  description: 'Maior parque urbano de São Paulo, com lagos e ciclovia.',
  category: 'park',
  environment: 'urban',
  coordinates: { lat: -23.5874, lon: -46.6576 },
};

describe('CreateLocation', () => {
  let repository: InMemoryLocationRepository;
  let clock: FakeClock;
  let createLocation: CreateLocation;

  beforeEach(() => {
    repository = new InMemoryLocationRepository();
    clock = new FakeClock('2026-11-19T15:00:00.000Z');
    createLocation = new CreateLocation(
      repository,
      clock,
      new DuplicateGuard(repository, new KeyedLock(), RADIUS_METERS),
    );
  });

  it('saves the new location and returns it', async () => {
    const location = await createLocation.execute(input);

    expect(repository.saved).toEqual([location]);
    expect(location.name.value).toBe('Parque Ibirapuera');
  });

  it('stamps the location with the current time from the clock', async () => {
    const location = await createLocation.execute(input);

    expect(location.createdAt).toEqual(new Date('2026-11-19T15:00:00.000Z'));
  });

  it('saves nothing when a business rule is broken', async () => {
    await expect(
      createLocation.execute({ ...input, category: 'trail', environment: 'urban' }),
    ).rejects.toThrow(IncompatibleEnvironmentError);

    expect(repository.saved).toEqual([]);
  });

  describe('duplicate detection (RN-03)', () => {
    it('rejects a similar location of the same category within the radius', async () => {
      const existing = await createLocation.execute(input);

      const attempt = createLocation.execute({
        ...input,
        name: 'Parque do Ibirapuera',
        coordinates: north(40),
      });

      await expect(attempt).rejects.toThrow(DuplicateLocationError);
      await expect(attempt).rejects.toMatchObject({
        details: { conflictingLocationId: existing.id, distanceMeters: 40 },
      });
      expect(repository.saved).toEqual([existing]);
    });

    it('accepts the same name beyond the radius', async () => {
      await createLocation.execute(input);

      await createLocation.execute({ ...input, coordinates: north(150) });

      expect(repository.saved).toHaveLength(2);
    });

    it('accepts a different name at the same point', async () => {
      await createLocation.execute(input);

      await createLocation.execute({ ...input, name: 'Parque Villa-Lobos' });

      expect(repository.saved).toHaveLength(2);
    });

    it('fails closed: when the check fails, nothing is saved', async () => {
      jest.spyOn(repository, 'findNearby').mockRejectedValueOnce(new Error('database down'));

      await expect(createLocation.execute(input)).rejects.toThrow('database down');
      expect(repository.saved).toEqual([]);
    });

    it('lets exactly one of two concurrent identical requests through', async () => {
      const results = await Promise.allSettled([
        createLocation.execute(input),
        createLocation.execute(input),
      ]);

      expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
      expect(repository.saved).toHaveLength(1);
    });
  });
});
