import {
  CATEGORIES,
  type Category,
  ENVIRONMENTS,
  type Environment,
  IncompatibleEnvironmentError,
} from './category';
import { InvalidCoordinatesError } from './coordinates';
import { InvalidDescriptionError, Location, type CreateLocationProps } from './location';
import { InvalidLocationNameError } from './location-name';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const NOW = new Date('2026-11-19T15:00:00.000Z');

function validProps(overrides: Partial<CreateLocationProps> = {}): CreateLocationProps {
  return {
    name: 'Parque Ibirapuera',
    description: 'Maior parque urbano de São Paulo, com lagos e ciclovia.',
    category: 'park',
    environment: 'urban',
    coordinates: { lat: -23.5874, lon: -46.6576 },
    ...overrides,
  };
}

// Tabela do escopo é repetida aqui de propósito: o teste não deve ler o mapa que testa.
const ALLOWED: Record<Category, readonly Environment[]> = {
  trail: ['nature'],
  waterfall: ['nature'],
  peak: ['nature'],
  camp_site: ['nature'],
  viewpoint: ['nature', 'urban'],
  beach: ['nature', 'urban'],
  nature_reserve: ['nature', 'urban'],
  lake: ['nature', 'urban'],
  park: ['urban'],
  botanical_garden: ['urban'],
};

describe('Location', () => {
  describe('create', () => {
    it('builds a new location ready to be saved', () => {
      const location = Location.create(validProps(), NOW);

      expect(location.id).toMatch(UUID_V4);
      expect(location.name.value).toBe('Parque Ibirapuera');
      expect(location.description).toBe('Maior parque urbano de São Paulo, com lagos e ciclovia.');
      expect(location.category).toBe('park');
      expect(location.environment).toBe('urban');
      expect(location.coordinates.lat).toBe(-23.5874);
      expect(location.coordinates.lon).toBe(-46.6576);
      expect(location.createdAt).toEqual(NOW);
      expect(location.updatedAt).toEqual(NOW);
      expect(location.lastEditedAt).toBeNull();
      expect(location.version).toBe(1);
    });

    it('generates a different id for each location', () => {
      const a = Location.create(validProps(), NOW);
      const b = Location.create(validProps(), NOW);

      expect(a.id).not.toBe(b.id);
    });

    it('keeps its own copy of the dates', () => {
      const now = new Date(NOW);
      const location = Location.create(validProps(), now);

      now.setFullYear(2000);

      expect(location.createdAt).toEqual(NOW);
      expect(location.updatedAt).toEqual(NOW);
    });

    it('normalizes the name', () => {
      const location = Location.create(validProps({ name: '  Parque   Ibirapuera ' }), NOW);

      expect(location.name.value).toBe('Parque Ibirapuera');
    });

    it('rejects an invalid name', () => {
      expect(() => Location.create(validProps({ name: 'ab' }), NOW)).toThrow(
        InvalidLocationNameError,
      );
    });

    it('rejects invalid coordinates', () => {
      expect(() => Location.create(validProps({ coordinates: { lat: 91, lon: 0 } }), NOW)).toThrow(
        InvalidCoordinatesError,
      );
    });

    describe('description', () => {
      it('is trimmed', () => {
        const location = Location.create(
          validProps({ description: '   Um parque bem arborizado.   ' }),
          NOW,
        );

        expect(location.description).toBe('Um parque bem arborizado.');
      });

      it.each([
        ['10 characters', 'a'.repeat(10)],
        ['280 characters', 'a'.repeat(280)],
        ['280 emojis, each 2 UTF-16 units', '🌳'.repeat(280)],
        ['10 characters after trimming', `   ${'a'.repeat(10)}   `],
      ])('accepts %s', (_case, description) => {
        expect(() => Location.create(validProps({ description }), NOW)).not.toThrow();
      });

      it.each([
        ['empty', ''],
        ['9 characters', 'a'.repeat(9)],
        ['9 characters after trimming', `   ${'a'.repeat(9)}   `],
        ['281 characters', 'a'.repeat(281)],
      ])('rejects %s', (_case, description) => {
        expect(() => Location.create(validProps({ description }), NOW)).toThrow(
          InvalidDescriptionError,
        );
      });

      it('exposes the error code used by the HTTP layer', () => {
        expect(() => Location.create(validProps({ description: 'curta' }), NOW)).toThrow(
          expect.objectContaining({ code: 'invalid-location-description' }),
        );
      });
    });

    describe('category and environment', () => {
      it('covers every category of the scope', () => {
        expect([...CATEGORIES].sort()).toEqual(Object.keys(ALLOWED).sort());
        expect([...ENVIRONMENTS].sort()).toEqual(['nature', 'urban']);
      });

      const pairs = CATEGORIES.flatMap((category) =>
        ENVIRONMENTS.map((environment) => ({
          category,
          environment,
          allowed: ALLOWED[category].includes(environment),
        })),
      );

      it.each(pairs.filter((pair) => pair.allowed))(
        'accepts $category in $environment',
        ({ category, environment }) => {
          expect(() => Location.create(validProps({ category, environment }), NOW)).not.toThrow();
        },
      );

      it.each(pairs.filter((pair) => !pair.allowed))(
        'rejects $category in $environment',
        ({ category, environment }) => {
          expect(() => Location.create(validProps({ category, environment }), NOW)).toThrow(
            IncompatibleEnvironmentError,
          );
        },
      );

      it('tells the client which environments the category accepts', () => {
        expect(() =>
          Location.create(validProps({ category: 'trail', environment: 'urban' }), NOW),
        ).toThrow(
          expect.objectContaining({
            code: 'incompatible-environment',
            details: { category: 'trail', environment: 'urban', allowedEnvironments: ['nature'] },
          }),
        );
      });
    });
  });

  describe('restore', () => {
    it('rehydrates every field exactly as stored, without revalidating', () => {
      const stored = {
        id: '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f',
        // Valores que o create recusaria: o restore confia no que já foi validado ao salvar.
        name: 'ab',
        description: 'curta',
        category: 'trail',
        environment: 'urban',
        coordinates: { lat: 91, lon: 0 },
        createdAt: new Date('2026-11-01T10:00:00.000Z'),
        updatedAt: new Date('2026-11-10T10:00:00.000Z'),
        lastEditedAt: new Date('2026-11-10T10:00:00.000Z'),
        version: 3,
      } as const;

      const location = Location.restore(stored);

      expect(location.id).toBe(stored.id);
      expect(location.name.value).toBe('ab');
      expect(location.description).toBe('curta');
      expect(location.category).toBe('trail');
      expect(location.environment).toBe('urban');
      expect(location.coordinates.lat).toBe(91);
      expect(location.createdAt).toEqual(stored.createdAt);
      expect(location.updatedAt).toEqual(stored.updatedAt);
      expect(location.lastEditedAt).toEqual(stored.lastEditedAt);
      expect(location.version).toBe(3);
    });
  });
});
