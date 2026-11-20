import { InMemoryLocationRepository } from '../../../test/support/in-memory-location.repository';
import { type CreateLocationProps, Location } from '../domain/location';
import { ListLocations } from './list-locations.use-case';

const park: CreateLocationProps = {
  name: 'Parque Ibirapuera',
  description: 'Maior parque urbano de São Paulo, com lagos e ciclovia.',
  category: 'park',
  environment: 'urban',
  coordinates: { lat: -23.5874, lon: -46.6576 },
};

const peak: CreateLocationProps = {
  name: 'Pico do Jaraguá',
  description: 'Ponto mais alto da cidade de São Paulo, com trilhas.',
  category: 'peak',
  environment: 'nature',
  coordinates: { lat: -23.4566, lon: -46.7667 },
};

describe('ListLocations', () => {
  let repository: InMemoryLocationRepository;
  let listLocations: ListLocations;

  const seed = (props: CreateLocationProps, createdAt: string): Location => {
    const location = Location.create(props, new Date(createdAt));
    repository.saved.push(location);
    return location;
  };

  beforeEach(() => {
    repository = new InMemoryLocationRepository();
    listLocations = new ListLocations(repository);
  });

  it('returns the requested page with the pagination meta', async () => {
    const older = seed(park, '2026-11-19T10:00:00.000Z');
    const newer = seed(peak, '2026-11-19T11:00:00.000Z');

    const result = await listLocations.execute({ page: 1, limit: 20 });

    expect(result).toEqual({ items: [newer, older], page: 1, limit: 20, total: 2, totalPages: 1 });
  });

  it('rounds the number of pages up', async () => {
    seed(park, '2026-11-19T10:00:00.000Z');
    seed(peak, '2026-11-19T11:00:00.000Z');
    seed({ ...park, name: 'Parque Villa-Lobos' }, '2026-11-19T12:00:00.000Z');

    const result = await listLocations.execute({ page: 2, limit: 2 });

    expect(result).toMatchObject({ total: 3, totalPages: 2 });
    expect(result.items).toHaveLength(1);
  });

  it('answers an empty catalog with zero pages', async () => {
    const result = await listLocations.execute({ page: 1, limit: 20 });

    expect(result).toEqual({ items: [], page: 1, limit: 20, total: 0, totalPages: 0 });
  });

  it('answers a page past the last one with no items but the real total', async () => {
    seed(park, '2026-11-19T10:00:00.000Z');

    const result = await listLocations.execute({ page: 5, limit: 20 });

    expect(result).toMatchObject({ items: [], page: 5, total: 1, totalPages: 1 });
  });

  it('filters by category and environment', async () => {
    seed(park, '2026-11-19T10:00:00.000Z');
    const pico = seed(peak, '2026-11-19T11:00:00.000Z');

    const result = await listLocations.execute({
      page: 1,
      limit: 20,
      category: 'peak',
      environment: 'nature',
    });

    expect(result.items).toEqual([pico]);
  });

  it('searches the name ignoring case, accents and punctuation', async () => {
    seed(park, '2026-11-19T10:00:00.000Z');
    const pico = seed(peak, '2026-11-19T11:00:00.000Z');

    const result = await listLocations.execute({ page: 1, limit: 20, q: '  JARAGUÁ!' });

    expect(result.items).toEqual([pico]);
  });
});
