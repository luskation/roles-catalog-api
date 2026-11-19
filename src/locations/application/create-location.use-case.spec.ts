import { FakeClock } from '../../../test/support/fake-clock';
import { IncompatibleEnvironmentError } from '../domain/category';
import type { CreateLocationProps, Location } from '../domain/location';
import { CreateLocation } from './create-location.use-case';
import { LocationRepository } from './location.repository';

class InMemoryLocationRepository extends LocationRepository {
  readonly saved: Location[] = [];

  insert(location: Location): Promise<void> {
    this.saved.push(location);
    return Promise.resolve();
  }
}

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
    createLocation = new CreateLocation(repository, clock);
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
});
