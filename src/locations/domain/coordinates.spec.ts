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

  describe('distanceTo', () => {
    const ibirapuera = Coordinates.create({ lat: -23.5874, lon: -46.6576 });

    it('is zero for the same point', () => {
      expect(ibirapuera.distanceTo(ibirapuera)).toBe(0);
    });

    it('measures one degree of latitude as about 111.32 km on the MongoDB sphere', () => {
      const north = Coordinates.create({ lat: 1, lon: 0 });

      expect(Coordinates.create({ lat: 0, lon: 0 }).distanceTo(north)).toBeCloseTo(111_319, 0);
    });

    it('is symmetric', () => {
      const jaragua = Coordinates.create({ lat: -23.4566, lon: -46.7667 });

      expect(ibirapuera.distanceTo(jaragua)).toBe(jaragua.distanceTo(ibirapuera));
    });

    it('measures short distances in meters', () => {
      // 40 m para o norte: 40 / 6.378.100 rad.
      const nearby = Coordinates.create({
        lat: -23.5874 + (40 / 6_378_100) * (180 / Math.PI),
        lon: -46.6576,
      });

      expect(ibirapuera.distanceTo(nearby)).toBeCloseTo(40, 6);
    });
  });
});
