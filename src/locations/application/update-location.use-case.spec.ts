import { FakeClock } from '../../../test/support/fake-clock';
import { InMemoryLocationRepository } from '../../../test/support/in-memory-location.repository';
import { KeyedLock } from '../../shared/concurrency/keyed-lock';
import { IncompatibleEnvironmentError } from '../domain/category';
import { DuplicateLocationError } from '../domain/duplicate-detection';
import { DailyEditLimitError } from '../domain/edit-limit';
import {
  type CreateLocationProps,
  Location,
  LocationNotFoundError,
  StaleLocationVersionError,
} from '../domain/location';
import { DuplicateGuard } from './duplicate-guard';
import { UpdateLocation } from './update-location.use-case';

const RADIUS_METERS = 100;
const CREATED_AT = new Date('2026-11-19T15:00:00.000Z');
const NOW = '2026-11-20T18:30:00.000Z';

const ibirapuera: CreateLocationProps = {
  name: 'Parque Ibirapuera',
  description: 'Maior parque urbano de São Paulo, com lagos e ciclovia.',
  category: 'park',
  environment: 'urban',
  coordinates: { lat: -23.5874, lon: -46.6576 },
};

// Desloca para o norte em metros, no raio que o Coordinates.distanceTo usa.
const north = (meters: number): { lat: number; lon: number } => ({
  lat: -23.5874 + (meters / 6_378_100) * (180 / Math.PI),
  lon: -46.6576,
});

describe('UpdateLocation', () => {
  let repository: InMemoryLocationRepository;
  let updateLocation: UpdateLocation;
  let location: Location;

  const seed = (props: CreateLocationProps): Location => {
    const seeded = Location.create(props, CREATED_AT);
    repository.saved.push(seeded);
    return seeded;
  };

  beforeEach(() => {
    repository = new InMemoryLocationRepository();
    updateLocation = new UpdateLocation(
      repository,
      new FakeClock(NOW),
      new DuplicateGuard(repository, new KeyedLock(), RADIUS_METERS),
    );
    location = seed(ibirapuera);
  });

  const update = (
    changes: Partial<CreateLocationProps>,
    expectedVersions: readonly number[] = [1],
  ): Promise<Location> => updateLocation.execute({ id: location.id, expectedVersions, changes });

  it('saves the edit and returns it with the next version', async () => {
    const updated = await update({ description: 'Parque com lagos, museus e muita sombra.' });

    expect(updated).toMatchObject({ version: 2, lastEditedAt: new Date(NOW) });
    expect(repository.saved).toEqual([updated]);
  });

  it('fails with LocationNotFoundError for an unknown id', async () => {
    const id = '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f';

    await expect(
      updateLocation.execute({ id, expectedVersions: [1], changes: { name: 'Novo nome' } }),
    ).rejects.toThrow(new LocationNotFoundError(id));
  });

  describe('If-Match', () => {
    it('rejects a stale version without saving', async () => {
      await expect(update({ name: 'Parque do Ibirapuera' }, [2])).rejects.toThrow(
        StaleLocationVersionError,
      );
      expect(repository.saved).toEqual([location]);
    });

    it('accepts the edit when any of the given versions is the current one', async () => {
      await expect(update({ name: 'Parque do Ibirapuera' }, [7, 1])).resolves.toMatchObject({
        version: 2,
      });
    });

    it('rejects when no version is given, as with an unparseable If-Match', async () => {
      await expect(update({ name: 'Parque do Ibirapuera' }, [])).rejects.toThrow(
        StaleLocationVersionError,
      );
    });

    it('checks the version even when the edit changes nothing', async () => {
      await expect(update({ name: ibirapuera.name }, [2])).rejects.toThrow(
        StaleLocationVersionError,
      );
    });

    it('rejects the edit when another one is saved between the read and the write', async () => {
      jest.spyOn(repository, 'update').mockResolvedValueOnce(false);

      await expect(update({ name: 'Parque do Ibirapuera' })).rejects.toThrow(
        StaleLocationVersionError,
      );
    });
  });

  describe('no-op edit', () => {
    it('returns the stored location and saves nothing', async () => {
      const save = jest.spyOn(repository, 'update');

      await expect(update({ name: '  Parque   Ibirapuera ' })).resolves.toBe(location);
      expect(save).not.toHaveBeenCalled();
    });
  });

  describe('daily edit limit (RN-05)', () => {
    it('rejects a second edit on the same day without saving', async () => {
      const first = await update({ name: 'Parque do Ibirapuera' });

      await expect(
        update({ description: 'Parque com lagos, museus e muita sombra.' }, [2]),
      ).rejects.toThrow(DailyEditLimitError);
      expect(repository.saved).toEqual([first]);
    });
  });

  it('revalidates the final category and environment without saving', async () => {
    await expect(update({ category: 'trail' })).rejects.toThrow(IncompatibleEnvironmentError);
    expect(repository.saved).toEqual([location]);
  });

  describe('duplicate detection (RN-03)', () => {
    it('rejects a rename that makes it a duplicate of a nearby location', async () => {
      const other = seed({ ...ibirapuera, name: 'Parque Villa-Lobos', coordinates: north(40) });

      const attempt = updateLocation.execute({
        id: other.id,
        expectedVersions: [1],
        changes: { name: 'Parque do Ibirapuera' },
      });

      await expect(attempt).rejects.toThrow(DuplicateLocationError);
      await expect(attempt).rejects.toMatchObject({
        details: { conflictingLocationId: location.id, distanceMeters: 40 },
      });
    });

    it('rejects a category change that makes it a duplicate in the new category', async () => {
      const lake = seed({ ...ibirapuera, category: 'lake', name: 'Lago Ibirapuera' });
      const viewpoint = seed({
        ...ibirapuera,
        category: 'viewpoint',
        name: 'Lago Ibirapuera',
        coordinates: north(10),
      });

      await expect(
        updateLocation.execute({
          id: viewpoint.id,
          expectedVersions: [1],
          changes: { category: 'lake' },
        }),
      ).rejects.toMatchObject({ details: { conflictingLocationId: lake.id } });
    });

    it('never conflicts with itself when it moves a few meters', async () => {
      await expect(update({ coordinates: north(5) })).resolves.toMatchObject({ version: 2 });
    });

    it('skips the check when only the description or environment changes', async () => {
      const findNearby = jest.spyOn(repository, 'findNearby');

      await update({ description: 'Parque com lagos, museus e muita sombra.' });

      expect(findNearby).not.toHaveBeenCalled();
    });

    it('fails closed: when the check fails, nothing is saved', async () => {
      jest.spyOn(repository, 'findNearby').mockRejectedValueOnce(new Error('database down'));

      await expect(update({ name: 'Parque do Ibirapuera' })).rejects.toThrow('database down');
      expect(repository.saved).toEqual([location]);
    });
  });
});
