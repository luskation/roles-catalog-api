import { InMemoryLocationRepository } from '../../../test/support/in-memory-location.repository';
import { Location, LocationNotFoundError, StaleLocationVersionError } from '../domain/location';
import { DeleteLocation } from './delete-location.use-case';

const CREATED_AT = new Date('2026-11-19T15:00:00.000Z');
const UNKNOWN_ID = '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f';

describe('DeleteLocation', () => {
  let repository: InMemoryLocationRepository;
  let deleteLocation: DeleteLocation;
  let location: Location;

  beforeEach(() => {
    repository = new InMemoryLocationRepository();
    deleteLocation = new DeleteLocation(repository);
    location = Location.create(
      {
        name: 'Parque Ibirapuera',
        description: 'Maior parque urbano de São Paulo, com lagos e ciclovia.',
        category: 'park',
        environment: 'urban',
        coordinates: { lat: -23.5874, lon: -46.6576 },
      },
      CREATED_AT,
    );
    repository.saved.push(location);
  });

  it('removes the location for good', async () => {
    await deleteLocation.execute({ id: location.id, expectedVersions: [1] });

    expect(repository.saved).toEqual([]);
  });

  it('fails with LocationNotFoundError for an unknown id', async () => {
    await expect(deleteLocation.execute({ id: UNKNOWN_ID, expectedVersions: [1] })).rejects.toThrow(
      new LocationNotFoundError(UNKNOWN_ID),
    );
  });

  describe('If-Match', () => {
    it('rejects a stale version without deleting', async () => {
      await expect(
        deleteLocation.execute({ id: location.id, expectedVersions: [2] }),
      ).rejects.toThrow(StaleLocationVersionError);
      expect(repository.saved).toEqual([location]);
    });

    it('rejects when no version is given, as with an unparseable If-Match', async () => {
      await expect(
        deleteLocation.execute({ id: location.id, expectedVersions: [] }),
      ).rejects.toThrow(StaleLocationVersionError);
    });

    it('accepts the delete when any of the given versions is the current one', async () => {
      await deleteLocation.execute({ id: location.id, expectedVersions: [7, 1] });

      expect(repository.saved).toEqual([]);
    });

    it('rejects the delete when an edit is saved between the read and the delete', async () => {
      jest.spyOn(repository, 'delete').mockResolvedValueOnce(false);

      await expect(
        deleteLocation.execute({ id: location.id, expectedVersions: [1] }),
      ).rejects.toThrow(StaleLocationVersionError);
    });
  });
});
