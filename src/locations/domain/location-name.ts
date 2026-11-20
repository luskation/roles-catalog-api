import { DomainError } from '../../shared/domain/domain-error';
import { characterCount } from './character-count';

export const LOCATION_NAME_MIN_LENGTH = 3;
export const LOCATION_NAME_MAX_LENGTH = 100;

export class InvalidLocationNameError extends DomainError {
  readonly code = 'invalid-location-name';

  constructor() {
    super(
      `name must have between ${String(LOCATION_NAME_MIN_LENGTH)} and ${String(LOCATION_NAME_MAX_LENGTH)} characters.`,
      { field: 'name' },
    );
  }
}

export class LocationName {
  private constructor(readonly value: string) {}

  static create(raw: string): LocationName {
    // NFC primeiro: "é" pode chegar como um caractere ou como "e" + acento, e os dois precisam virar o mesmo texto antes de contar e comparar.
    const value = raw.normalize('NFC').trim().replace(/\s+/g, ' ');
    const length = characterCount(value);

    if (length < LOCATION_NAME_MIN_LENGTH || length > LOCATION_NAME_MAX_LENGTH) {
      throw new InvalidLocationNameError();
    }

    return new LocationName(value);
  }

  // Monta o nome com o que veio do banco, sem validar de novo: ele já foi validado quando foi salvo.
  static restore(value: string): LocationName {
    return new LocationName(value);
  }

  // Forma usada para busca e para comparar nomes na duplicidade: minúsculo, sem acento e sem pontuação.
  normalized(): string {
    return normalizeName(this.value);
  }
}

// A mesma normalização para texto solto, como o termo de busca (RN-02), que não precisa ser um nome válido.
export function normalizeName(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
