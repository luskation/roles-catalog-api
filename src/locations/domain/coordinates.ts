import { DomainError } from '../../shared/domain/domain-error';

export class InvalidCoordinatesError extends DomainError {
  readonly code = 'invalid-coordinates';

  constructor(axis: 'lat' | 'lon', range: string) {
    super(`${axis} must be a finite number between ${range}.`, { field: axis });
  }
}

interface CoordinatesProps {
  lat: number;
  lon: number;
}

// Ponto geográfico em graus decimais. A conversão para GeoJSON fica no mapper.
export class Coordinates {
  private constructor(
    readonly lat: number,
    readonly lon: number,
  ) {}

  static create({ lat, lon }: CoordinatesProps): Coordinates {
    // Number.isFinite já recusa NaN e ±Infinity, que passariam numa comparação de intervalo.
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      throw new InvalidCoordinatesError('lat', '-90 and 90');
    }
    if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
      throw new InvalidCoordinatesError('lon', '-180 and 180');
    }
    return new Coordinates(lat, lon);
  }

  // Monta a coordenada com o que veio do banco, sem validar de novo.
  static restore({ lat, lon }: CoordinatesProps): Coordinates {
    return new Coordinates(lat, lon);
  }

  equals(other: Coordinates): boolean {
    return this.lat === other.lat && this.lon === other.lon;
  }
}
