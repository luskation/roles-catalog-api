import { randomUUID } from 'node:crypto';
import { DomainError } from '../../shared/domain/domain-error';
import { characterCount } from './character-count';
import { assertCompatible, type Category, type Environment } from './category';
import { Coordinates } from './coordinates';
import { LocationName } from './location-name';

export const DESCRIPTION_MIN_LENGTH = 10;
export const DESCRIPTION_MAX_LENGTH = 280;

export class InvalidDescriptionError extends DomainError {
  readonly code = 'invalid-location-description';

  constructor() {
    super(
      `description must have between ${String(DESCRIPTION_MIN_LENGTH)} and ${String(DESCRIPTION_MAX_LENGTH)} characters.`,
      { field: 'description' },
    );
  }
}

export class LocationNotFoundError extends DomainError {
  readonly code = 'location-not-found';

  constructor(id: string) {
    super(`Location ${id} was not found.`);
  }
}

export interface CreateLocationProps {
  name: string;
  description: string;
  category: Category;
  environment: Environment;
  coordinates: { lat: number; lon: number };
}

// Como o local fica guardado no banco. O mapper usa isso para montar o Location de volta.
export interface LocationSnapshot extends CreateLocationProps {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  lastEditedAt: Date | null;
  version: number;
}

interface LocationState {
  id: string;
  name: LocationName;
  description: string;
  category: Category;
  environment: Environment;
  coordinates: Coordinates;
  createdAt: Date;
  updatedAt: Date;
  lastEditedAt: Date | null;
  version: number;
}

function validDescription(raw: string): string {
  const description = raw.trim();

  const length = characterCount(description);

  if (length < DESCRIPTION_MIN_LENGTH || length > DESCRIPTION_MAX_LENGTH) {
    throw new InvalidDescriptionError();
  }

  return description;
}

export class Location {
  readonly id: string;
  readonly name: LocationName;
  readonly description: string;
  readonly category: Category;
  readonly environment: Environment;
  readonly coordinates: Coordinates;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  // Última edição feita pelo cliente. Null até a primeira edição.
  readonly lastEditedAt: Date | null;
  // Controle otimista: o save só aplica se a versão no banco ainda for esta.
  readonly version: number;

  private constructor(state: LocationState) {
    this.id = state.id;
    this.name = state.name;
    this.description = state.description;
    this.category = state.category;
    this.environment = state.environment;
    this.coordinates = state.coordinates;
    this.createdAt = state.createdAt;
    this.updatedAt = state.updatedAt;
    this.lastEditedAt = state.lastEditedAt;
    this.version = state.version;
  }

  // Cria um local novo, validando todas as regras da RN-01.
  static create(props: CreateLocationProps, now: Date): Location {
    assertCompatible(props.category, props.environment);

    return new Location({
      id: randomUUID(),
      name: LocationName.create(props.name),
      description: validDescription(props.description),
      category: props.category,
      environment: props.environment,
      coordinates: Coordinates.create(props.coordinates),
      // Cópias: quem chamou pode alterar o Date depois sem mudar o local.
      createdAt: new Date(now),
      updatedAt: new Date(now),
      lastEditedAt: null,
      version: 1,
    });
  }

  // Monta o local com o que veio do banco, sem validar de novo: as regras já foram checadas quando ele foi salvo.
  static restore(snapshot: LocationSnapshot): Location {
    return new Location({
      ...snapshot,
      name: LocationName.restore(snapshot.name),
      coordinates: Coordinates.restore(snapshot.coordinates),
    });
  }
}
