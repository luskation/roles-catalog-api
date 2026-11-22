import { gridKey, snapToGrid } from './coordinate-grid';

describe('coordinate grid', () => {
  describe('snapToGrid', () => {
    it.each([
      [
        { lat: -23.5874, lon: -46.6576 },
        { lat: -23.59, lon: -46.66 },
      ],
      [
        { lat: 10.004, lon: 20.006 },
        { lat: 10, lon: 20.01 },
      ],
      [
        { lat: 90, lon: -180 },
        { lat: 90, lon: -180 },
      ],
    ])('rounds %p to 2 decimals', (point, expected) => {
      expect(snapToGrid(point)).toEqual(expected);
    });

    it('never yields -0, so 0 and -0 share the same cache entry', () => {
      const snapped = snapToGrid({ lat: -0.001, lon: -0.004 });

      expect(Object.is(snapped.lat, -0)).toBe(false);
      expect(Object.is(snapped.lon, -0)).toBe(false);
    });
  });

  describe('gridKey', () => {
    it('is the snapped coordinate with 2 fixed decimals', () => {
      expect(gridKey({ lat: -23.5874, lon: -46.6576 })).toBe('-23.59,-46.66');
      expect(gridKey({ lat: 10, lon: 20.1 })).toBe('10.00,20.10');
    });

    it('is the same for points in the same cell', () => {
      expect(gridKey({ lat: -23.5874, lon: -46.6576 })).toBe(
        gridKey({ lat: -23.5851, lon: -46.6612 }),
      );
    });

    it('differs for neighboring cells', () => {
      expect(gridKey({ lat: -23.5874, lon: -46.6576 })).not.toBe(
        gridKey({ lat: -23.5951, lon: -46.6576 }),
      );
    });

    it('treats -0 as 0', () => {
      expect(gridKey({ lat: -0.001, lon: 0 })).toBe('0.00,0.00');
    });
  });
});
