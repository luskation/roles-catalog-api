import { DomainError } from '../../shared/domain/domain-error';
import type { Category } from './category';
import { levenshtein } from './levenshtein';
import type { Location } from './location';
import type { LocationName } from './location-name';

export const NAME_SIMILARITY_THRESHOLD = 0.85;

// Palavras que não identificam o lugar: "Parque do Ibirapuera" e "Ibirapuera" são o mesmo nome.
const STOPWORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);

// A palavra genérica de cada categoria, já normalizada. Só sai do nome se o local for daquela
// categoria: "Mirante do Parque" é um mirante, e ali "parque" faz parte do nome.
const GENERIC_WORDS = {
  trail: ['trilha'],
  waterfall: ['cachoeira', 'cascata', 'salto'],
  peak: ['pico', 'morro', 'monte'],
  camp_site: ['camping', 'acampamento'],
  viewpoint: ['mirante'],
  beach: ['praia'],
  nature_reserve: ['parque estadual', 'reserva'],
  lake: ['lagoa', 'lago', 'represa'],
  park: ['parque'],
  botanical_garden: ['jardim botanico'],
} as const satisfies Record<Category, readonly string[]>;

export class DuplicateLocationError extends DomainError {
  readonly code = 'duplicate-location';

  constructor(conflictingLocationId: string, distanceMeters: number) {
    super(
      `A similar location of the same category already exists ${String(distanceMeters)} m away.`,
      { conflictingLocationId, distanceMeters },
    );
  }
}

export interface DuplicateMatch {
  location: Location;
  // Arredondada a 0,1 m. É esse valor que decide se está dentro do raio e que vai na resposta.
  distanceMeters: number;
}

function withoutPhrase(tokens: readonly string[], phrase: readonly string[]): string[] {
  const result: string[] = [];

  for (let index = 0; index < tokens.length;) {
    if (phrase.every((word, offset) => tokens[index + offset] === word)) {
      index += phrase.length;
    } else {
      result.push(tokens[index] ?? '');
      index += 1;
    }
  }

  return result;
}

function identifyingTokens(name: LocationName, category: Category): string[] {
  const tokens = name.normalized().split(' ').filter(Boolean);
  const meaningful = (list: readonly string[]): string[] =>
    list.filter((token) => !STOPWORDS.has(token));

  const generic = [...GENERIC_WORDS[category]].sort((a, b) => b.length - a.length);
  const specific = meaningful(
    generic.reduce((rest, phrase) => withoutPhrase(rest, phrase.split(' ')), tokens),
  );
  if (specific.length > 0) return specific;

  const withoutStopwords = meaningful(tokens);
  if (withoutStopwords.length > 0) return withoutStopwords;

  return tokens.length > 0 ? tokens : [name.value];
}

function similarity(a: string, b: string): number {
  const longest = Math.max(Array.from(a).length, Array.from(b).length);
  return longest === 0 ? 1 : 1 - levenshtein(a, b) / longest;
}

// Critério de nome semelhante da RN-03. Basta um destes, comparando os tokens que identificam o lugar:
// 1. iguais na mesma ordem;
// 2. os mesmos tokens em qualquer ordem;
// 3. similaridade de Levenshtein ≥ NAME_SIMILARITY_THRESHOLD (pega erros de digitação).
export function isSimilarName(a: LocationName, b: LocationName, category: Category): boolean {
  const tokensA = identifyingTokens(a, category);
  const tokensB = identifyingTokens(b, category);
  const textA = tokensA.join(' ');
  const textB = tokensB.join(' ');

  if (textA === textB) return true;
  if ([...tokensA].sort().join(' ') === [...tokensB].sort().join(' ')) return true;
  return similarity(textA, textB) >= NAME_SIMILARITY_THRESHOLD;
}

// Procura, entre os candidatos, o local mais próximo que conta como duplicado de `location`:
// mesma categoria, até `radiusMeters` de distância (inclusive) e nome semelhante.
export function findDuplicate(
  location: Location,
  candidates: readonly Location[],
  radiusMeters: number,
): DuplicateMatch | null {
  let nearest: DuplicateMatch | null = null;

  for (const candidate of candidates) {
    if (candidate.id === location.id || candidate.category !== location.category) continue;

    const distanceMeters =
      Math.round(location.coordinates.distanceTo(candidate.coordinates) * 10) / 10;

    if (distanceMeters > radiusMeters) continue;
    if (nearest !== null && distanceMeters >= nearest.distanceMeters) continue;
    if (!isSimilarName(location.name, candidate.name, location.category)) continue;

    nearest = { location: candidate, distanceMeters };
  }

  return nearest;
}

// A edição só precisa checar duplicidade de novo se mudou algo que entra no critério: nome, categoria ou coordenada. Descrição e ambiente não mudam quem é o lugar.
export function affectsDuplicateCheck(before: Location, after: Location): boolean {
  return (
    after.name.value !== before.name.value ||
    after.category !== before.category ||
    !after.coordinates.equals(before.coordinates)
  );
}
