import { domainErrorMappings } from '../shared/http/domain-error-mappings';
import { IncompatibleEnvironmentError } from './domain/category';
import { InvalidCoordinatesError } from './domain/coordinates';
import { InvalidDescriptionError } from './domain/location';
import { InvalidLocationNameError } from './domain/location-name';

// Todo erro de domínio de locations precisa de um status HTTP; sem mapa ele viraria 500.
describe('location domain errors mapping', () => {
  it.each([
    [new InvalidLocationNameError(), 400],
    [new InvalidDescriptionError(), 400],
    [new InvalidCoordinatesError('lat', '-90 and 90'), 400],
    [new IncompatibleEnvironmentError('trail', 'urban'), 422],
  ])('maps %p to %d', (error, status) => {
    expect(domainErrorMappings[error.code]).toMatchObject({ status });
  });
});
