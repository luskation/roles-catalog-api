import { Location } from '../domain/location';
import { toLocation, toLocationDocument } from './location-document.mapper';

const location = Location.create(
  {
    name: 'Pico do Jaraguá',
    description: 'Ponto mais alto da cidade de São Paulo, com trilhas.',
    category: 'peak',
    environment: 'nature',
    coordinates: { lat: -23.4566, lon: -46.7667 },
  },
  new Date('2026-11-19T15:00:00.000Z'),
);

describe('location document mapper', () => {
  it('stores coordinates as a GeoJSON point in [lon, lat] order', () => {
    expect(toLocationDocument(location).location).toEqual({
      type: 'Point',
      coordinates: [-46.7667, -23.4566],
    });
  });

  it('uses the domain id as _id and stores the normalized name', () => {
    const document = toLocationDocument(location);

    expect(document._id).toBe(location.id);
    expect(document.nameNormalized).toBe('pico do jaragua');
  });

  it('rebuilds an equal location from the document', () => {
    const restored = toLocation(toLocationDocument(location));

    expect(restored).toEqual(location);
  });
});
