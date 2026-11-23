import { domainErrorMappings } from '../shared/http/domain-error-mappings';
import {
  WeatherProviderCircuitOpenError,
  WeatherProviderRateLimitedError,
  WeatherProviderTimeoutError,
  WeatherProviderUnavailableError,
} from './domain/weather-errors';

// Todo erro de domínio de weather precisa de um status HTTP; sem mapa ele viraria 500.
describe('weather domain errors mapping', () => {
  it.each([
    [new WeatherProviderUnavailableError(), 502],
    [new WeatherProviderRateLimitedError(60), 503],
    [new WeatherProviderTimeoutError(), 504],
    [new WeatherProviderCircuitOpenError(30), 503],
  ])('maps %p to %d', (error, status) => {
    expect(domainErrorMappings[error.code]).toMatchObject({ status });
  });
});
