import { InMemoryLocationRepository } from '../../../test/support/in-memory-location.repository';
import { Location, LocationNotFoundError } from '../domain/location';
import { GetLocation } from './get-location.use-case';

describe('GetLocation', () => {
  let repository: InMemoryLocationRepository;
  let getLocation: GetLocation;

  beforeEach(() => {
    repository = new InMemoryLocationRepository();
    getLocation = new GetLocation(repository);
  });

  it('returns the location with the given id', async () => {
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

    await expect(getLocation.execute(location.id)).resolves.toBe(location);
  });

  it('fails with LocationNotFoundError when no location has the id', async () => {
    const id = '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f';

    await expect(getLocation.execute(id)).rejects.toThrow(new LocationNotFoundError(id));
  });
});
