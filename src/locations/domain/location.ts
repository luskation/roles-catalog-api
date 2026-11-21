import { randomUUID } from 'node:crypto';
import { DomainError } from '../../shared/domain/domain-error';
import { characterCount } from './character-count';
import { assertCompatible, type Category, type Environment } from './category';
import { Coordinates } from './coordinates';
import { DailyEditLimitError, nextEditAllowedAt } from './edit-limit';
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

// O cliente editou a partir de uma versão que não é mais a atual (If-Match desatualizado, ou
// outra edição salva entre a leitura e a escrita). Ele precisa ler de novo antes de editar.
export class StaleLocationVersionError extends DomainError {
  readonly code = 'stale-location-version';

  constructor(id: string) {
    super(
      `Location ${id} has changed since it was read. Get it again and retry with the new ETag.`,
    );
  }
}

export interface CreateLocationProps {
  name: string;
  description: string;
  category: Category;
  environment: Environment;
  coordinates: { lat: number; lon: number };
}

// Campos que o cliente pode mudar numa edição (RN-04). Ausente = não muda. O id nunca muda.
export type LocationChanges = Partial<CreateLocationProps>;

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

  update(changes: LocationChanges, now: Date): Location {
    const name = changes.name === undefined ? this.name : LocationName.create(changes.name);
    const description =
      changes.description === undefined ? this.description : validDescription(changes.description);
    const category = changes.category ?? this.category;
    const environment = changes.environment ?? this.environment;
    const coordinates =
      changes.coordinates === undefined
        ? this.coordinates
        : Coordinates.create(changes.coordinates);

    assertCompatible(category, environment);

    const changed =
      name.value !== this.name.value ||
      description !== this.description ||
      category !== this.category ||
      environment !== this.environment ||
      !coordinates.equals(this.coordinates);

    // Edição sem mudança não conta para o limite diário, por isso a checagem vem depois.
    if (!changed) {
      return this;
    }

    if (this.lastEditedAt !== null) {
      const nextEdit = nextEditAllowedAt(this.lastEditedAt);

      if (now.getTime() < nextEdit.getTime()) {
        throw new DailyEditLimitError(this.id, nextEdit);
      }
    }

    return new Location({
      id: this.id,
      name,
      description,
      category,
      environment,
      coordinates,
      createdAt: this.createdAt,
      updatedAt: new Date(now),
      lastEditedAt: new Date(now),
      version: this.version + 1,
    });
  }
}
