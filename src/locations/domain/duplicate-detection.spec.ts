import type { Category } from './category';
import {
  affectsDuplicateCheck,
  findDuplicate,
  isSimilarName,
  NAME_SIMILARITY_THRESHOLD,
} from './duplicate-detection';
import { type CreateLocationProps, Location } from './location';
import { LocationName } from './location-name';

const similar = (a: string, b: string, category: Category = 'park'): boolean =>
  isSimilarName(LocationName.create(a), LocationName.create(b), category);

describe('isSimilarName', () => {
  it('uses 0.85 as the Levenshtein similarity threshold', () => {
    expect(NAME_SIMILARITY_THRESHOLD).toBe(0.85);
  });

  describe('equal after normalization', () => {
    it.each([
      ['Parque Ibirapuera', 'parque ibirapuera'],
      ['Parque Ibirapuera', 'PARQUE   IBIRAPUERA!'],
      ['Parque Ibirapuera', 'Parque do Ibirapuera'],
      ['Parque Ibirapuera', 'Ibirapuera'],
      ['Parque da Água Branca', 'Agua Branca'],
    ])('"%s" ~ "%s"', (a, b) => {
      expect(similar(a, b)).toBe(true);
    });

    it.each([
      ['peak', 'Pico do Jaraguá', 'Morro do Jaraguá'],
      ['waterfall', 'Cachoeira do Saltão', 'Salto do Saltão'],
      ['botanical_garden', 'Jardim Botânico de São Paulo', 'São Paulo'],
      ['nature_reserve', 'Parque Estadual da Cantareira', 'Reserva da Cantareira'],
      ['lake', 'Lagoa dos Patos', 'Lago dos Patos'],
    ] as const)('removes the generic words of %s: "%s" ~ "%s"', (category, a, b) => {
      expect(similar(a, b, category)).toBe(true);
    });

    it('only removes the generic words of the location category', () => {
      // "parque" é genérico para park, mas faz parte do nome de um mirante.
      expect(similar('Mirante do Parque', 'Mirante da Praça', 'viewpoint')).toBe(false);
    });

    it('falls back to the full name when only generic words and stopwords are left', () => {
      expect(similar('Parque', 'Parque')).toBe(true);
      expect(similar('Parque do Lago', 'Lago')).toBe(true);
      expect(similar('Praia', 'Praia do Forte', 'beach')).toBe(false);
    });
  });

  describe('same tokens in any order', () => {
    it.each([
      ['Parque Villa Lobos', 'Parque Lobos Villa'],
      ['Mirante Nove de Julho', 'Mirante Julho Nove'],
    ])('"%s" ~ "%s"', (a, b) => {
      expect(similar(a, b, 'park')).toBe(true);
    });
  });

  describe('Levenshtein similarity', () => {
    it.each([
      ['Parque Ibirapuera', 'Parque Ibirapuerra'],
      ['Parque Ibirapuera', 'Parque Ibirapoera'],
      ['Parque Villa-Lobos', 'Parque Vila Lobos'],
    ])('accepts a typo: "%s" ~ "%s"', (a, b) => {
      expect(similar(a, b)).toBe(true);
    });

    it.each([
      ['Parque Ibirapuera', 'Parque Villa-Lobos'],
      ['Parque do Carmo', 'Parque do Cordeiro'],
      ['Parque Azul', 'Parque Verde'],
    ])('rejects different names: "%s" vs "%s"', (a, b) => {
      expect(similar(a, b)).toBe(false);
    });

    it('needs at least 0.85: one edit in a 6-letter name is 0.83, not similar', () => {
      // "aurora" × "aurore": 1 edição em 6 letras → 1 - 1/6 = 0,83.
      expect(similar('Parque Aurora', 'Parque Aurore')).toBe(false);
    });

    it('accepts exactly 0.85 or more: one edit in a 7-letter name is 0.86', () => {
      // "jacarei" × "jacarai": 1 edição em 7 letras.
      expect(similar('Parque Jacareí', 'Parque Jacaraí')).toBe(true);
      expect(similar('Parque Jaguaré', 'Parque Jaguari')).toBe(true);
    });
  });
});

describe('findDuplicate', () => {
  const now = new Date('2026-11-19T15:00:00.000Z');
  const ibirapuera: CreateLocationProps = {
    name: 'Parque Ibirapuera',
    description: 'Maior parque urbano de São Paulo, com lagos e ciclovia.',
    category: 'park',
    environment: 'urban',
    coordinates: { lat: -23.5874, lon: -46.6576 },
  };
  // Desloca para o norte em metros, no mesmo raio que o Coordinates.distanceTo usa.
  const north = (meters: number): { lat: number; lon: number } => ({
    lat: -23.5874 + (meters / 6_378_100) * (180 / Math.PI),
    lon: -46.6576,
  });
  const at = (meters: number, name = 'Parque do Ibirapuera'): Location =>
    Location.create({ ...ibirapuera, name, coordinates: north(meters) }, now);

  const candidate = Location.create(ibirapuera, now);

  it('finds a similar location of the same category within the radius', () => {
    const existing = at(40);

    expect(findDuplicate(candidate, [existing], 100)).toEqual({
      location: existing,
      distanceMeters: 40,
    });
  });

  it('counts exactly the radius as a duplicate, after rounding to 0.1 m', () => {
    expect(findDuplicate(candidate, [at(100)], 100)).not.toBeNull();
    expect(findDuplicate(candidate, [at(100.04)], 100)).not.toBeNull();
    expect(findDuplicate(candidate, [at(100.1)], 100)).toBeNull();
  });

  it('ignores candidates with a different name', () => {
    expect(findDuplicate(candidate, [at(10, 'Parque Villa-Lobos')], 100)).toBeNull();
  });

  it('ignores candidates of another category, even with the same name nearby', () => {
    const lake = Location.create(
      { ...ibirapuera, category: 'lake', name: 'Lago do Ibirapuera', coordinates: north(10) },
      now,
    );

    expect(findDuplicate(candidate, [lake], 100)).toBeNull();
  });

  it('reports the nearest similar location when there are several', () => {
    const far = at(80);
    const near = at(20);

    expect(findDuplicate(candidate, [far, at(5, 'Parque Villa-Lobos'), near], 100)).toEqual({
      location: near,
      distanceMeters: 20,
    });
  });

  it('never matches the location with itself', () => {
    expect(findDuplicate(candidate, [candidate], 100)).toBeNull();
  });
});

describe('affectsDuplicateCheck', () => {
  const now = new Date('2026-11-19T15:00:00.000Z');
  const later = new Date('2026-11-20T15:00:00.000Z');
  const location = Location.create(
    {
      name: 'Lago do Ibirapuera',
      description: 'Lago no meio do parque, cercado de árvores.',
      category: 'lake',
      environment: 'urban',
      coordinates: { lat: -23.5874, lon: -46.6576 },
    },
    now,
  );

  it.each([
    ['the name', { name: 'Lago Ibirapuera' }],
    ['the category', { category: 'viewpoint' as const }],
    ['the coordinates', { coordinates: { lat: -23.5875, lon: -46.6576 } }],
  ])('is true when %s changes', (_, changes) => {
    expect(affectsDuplicateCheck(location, location.update(changes, later))).toBe(true);
  });

  it.each([
    ['the description', { description: 'Lago no meio do parque, com pedalinhos.' }],
    ['the environment', { environment: 'nature' as const }],
  ])('is false when only %s changes', (_, changes) => {
    expect(affectsDuplicateCheck(location, location.update(changes, later))).toBe(false);
  });
});
