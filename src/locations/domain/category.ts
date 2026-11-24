import { DomainError } from '../../shared/domain/domain-error';

export const ENVIRONMENTS = ['nature', 'urban'] as const;
export type Environment = (typeof ENVIRONMENTS)[number];

export const CATEGORIES = [
  'trail',
  'waterfall',
  'peak',
  'camp_site',
  'viewpoint',
  'beach',
  'nature_reserve',
  'lake',
  'park',
  'botanical_garden',
] as const;
export type Category = (typeof CATEGORIES)[number];

// Tabela da RN-01. O `satisfies` faz o TypeScript reclamar se faltar ou sobrar categoria.
const ALLOWED_ENVIRONMENTS = {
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
} as const satisfies Record<Category, readonly Environment[]>;

export function allowedEnvironments(category: Category): readonly Environment[] {
  return ALLOWED_ENVIRONMENTS[category];
}

export class IncompatibleEnvironmentError extends DomainError {
  readonly code = 'incompatible-environment';

  constructor(category: Category, environment: Environment) {
    const allowed = allowedEnvironments(category);
    const list = allowed.join(' or ');
    // O artigo segue a primeira palavra da lista: "a nature", mas "an urban".
    const article = /^[aeiou]/.test(list) ? 'an' : 'a';

    super(`A ${category} must be in ${article} ${list} environment, not ${environment}.`, {
      category,
      environment,
      allowedEnvironments: [...allowed],
    });
  }
}

export function assertCompatible(category: Category, environment: Environment): void {
  if (!allowedEnvironments(category).includes(environment)) {
    throw new IncompatibleEnvironmentError(category, environment);
  }
}
