import { FakeClock } from '../../test/support/fake-clock';
import { InMemoryLocationRepository } from '../../test/support/in-memory-location.repository';
import { CreateLocation } from '../locations/application/create-location.use-case';
import { DuplicateGuard } from '../locations/application/duplicate-guard';
import {
  CATEGORIES,
  ENVIRONMENTS,
  IncompatibleEnvironmentError,
} from '../locations/domain/category';
import type { CreateLocationProps } from '../locations/domain/location';
import { KeyedLock } from '../shared/concurrency/keyed-lock';
import { SAMPLE_LOCATIONS } from './sample-locations';
import { seedLocations } from './seed-locations';

const RADIUS_METERS = 100;

describe('seedLocations', () => {
  let repository: InMemoryLocationRepository;
  let createLocation: CreateLocation;

  beforeEach(() => {
    repository = new InMemoryLocationRepository();
    createLocation = new CreateLocation(
      repository,
      new FakeClock('2026-11-23T12:00:00.000Z'),
      new DuplicateGuard(repository, new KeyedLock(), RADIUS_METERS),
    );
  });

  it('creates every sample on an empty catalog', async () => {
    const result = await seedLocations(createLocation, SAMPLE_LOCATIONS);

    expect(result).toEqual({ created: SAMPLE_LOCATIONS.map(({ name }) => name), skipped: [] });
    expect(repository.saved).toHaveLength(SAMPLE_LOCATIONS.length);
  });

  it('creates nothing when it runs again', async () => {
    await seedLocations(createLocation, SAMPLE_LOCATIONS);

    const again = await seedLocations(createLocation, SAMPLE_LOCATIONS);

    expect(again).toEqual({ created: [], skipped: SAMPLE_LOCATIONS.map(({ name }) => name) });
    expect(repository.saved).toHaveLength(SAMPLE_LOCATIONS.length);
  });

  it('creates only the missing samples when some are already there', async () => {
    const [first, ...rest] = SAMPLE_LOCATIONS;
    await seedLocations(createLocation, rest);

    const result = await seedLocations(createLocation, SAMPLE_LOCATIONS);

    expect(result.created).toEqual([first?.name]);
    expect(repository.saved).toHaveLength(SAMPLE_LOCATIONS.length);
  });

  it('stops on any error other than a duplicate', async () => {
    const invalid: CreateLocationProps = {
      name: 'Trilha da Avenida Paulista',
      description: 'Uma trilha não pode ficar em ambiente urbano.',
      category: 'trail',
      environment: 'urban',
      coordinates: { lat: -23.5614, lon: -46.6559 },
    };

    await expect(seedLocations(createLocation, [invalid])).rejects.toBeInstanceOf(
      IncompatibleEnvironmentError,
    );
  });
});

describe('SAMPLE_LOCATIONS', () => {
  it('has about 20 locations', () => {
    expect(SAMPLE_LOCATIONS.length).toBeGreaterThanOrEqual(20);
  });

  it('covers every category and both environments', () => {
    expect(new Set(SAMPLE_LOCATIONS.map(({ category }) => category))).toEqual(new Set(CATEGORIES));
    expect(new Set(SAMPLE_LOCATIONS.map(({ environment }) => environment))).toEqual(
      new Set(ENVIRONMENTS),
    );
  });

  it('has unique names', () => {
    const names = SAMPLE_LOCATIONS.map(({ name }) => name);

    expect(new Set(names).size).toBe(names.length);
  });
});
