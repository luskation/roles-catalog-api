import { Coordinates, InvalidCoordinatesError } from './coordinates';

describe('Coordinates', () => {
  it.each([
    [0, 0],
    [-90, -180],
    [90, 180],
    [-23.5874, -46.6576],
  ])('accepts lat %d and lon %d', (lat, lon) => {
    const coordinates = Coordinates.create({ lat, lon });

    expect(coordinates.lat).toBe(lat);
    expect(coordinates.lon).toBe(lon);
  });

  it.each([
    ['lat above 90', 90.000001, 0],
    ['lat below -90', -90.000001, 0],
    ['lon above 180', 0, 180.000001],
    ['lon below -180', 0, -180.000001],
  ])('rejects %s', (_case, lat, lon) => {
    expect(() => Coordinates.create({ lat, lon })).toThrow(InvalidCoordinatesError);
  });

  it.each([NaN, Infinity, -Infinity])('rejects %d as lat or lon', (value) => {
    expect(() => Coordinates.create({ lat: value, lon: 0 })).toThrow(InvalidCoordinatesError);
    expect(() => Coordinates.create({ lat: 0, lon: value })).toThrow(InvalidCoordinatesError);
  });

  it('names the invalid axis in the error', () => {
    const create = (): Coordinates => Coordinates.create({ lat: 0, lon: 200 });

    expect(create).toThrow(expect.objectContaining({ code: 'invalid-coordinates' }));
    expect(create).toThrow(/lon/);
  });

  it('compares by value', () => {
    const a = Coordinates.create({ lat: -23.5, lon: -46.6 });

    expect(a.equals(Coordinates.create({ lat: -23.5, lon: -46.6 }))).toBe(true);
    expect(a.equals(Coordinates.create({ lat: -23.5, lon: -46.7 }))).toBe(false);
  });
});
