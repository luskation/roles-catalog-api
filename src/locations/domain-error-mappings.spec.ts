import { domainErrorMappings } from '../shared/http/domain-error-mappings';
import { IncompatibleEnvironmentError } from './domain/category';
import { InvalidCoordinatesError } from './domain/coordinates';
import { DuplicateLocationError } from './domain/duplicate-detection';
import { DailyEditLimitError } from './domain/edit-limit';
import {
  InvalidDescriptionError,
  LocationNotFoundError,
  StaleLocationVersionError,
} from './domain/location';
import { InvalidLocationNameError } from './domain/location-name';

// Todo erro de domínio de locations precisa de um status HTTP; sem mapa ele viraria 500.
describe('location domain errors mapping', () => {
  it.each([
    [new InvalidLocationNameError(), 400],
    [new InvalidDescriptionError(), 400],
    [new InvalidCoordinatesError('lat', '-90 and 90'), 400],
    [new IncompatibleEnvironmentError('trail', 'urban'), 422],
    [new DuplicateLocationError('3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f', 40), 409],
    [
      new DailyEditLimitError(
        '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f',
        new Date('2026-11-21T03:00:00.000Z'),
      ),
      409,
    ],
    [new LocationNotFoundError('3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f'), 404],
    [new StaleLocationVersionError('3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f'), 412],
  ])('maps %p to %d', (error, status) => {
    expect(domainErrorMappings[error.code]).toMatchObject({ status });
  });
});
