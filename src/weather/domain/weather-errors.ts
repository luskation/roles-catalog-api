import { DomainError } from '../../shared/domain/domain-error';

// Falhas do provedor de previsão. As mensagens chegam ao cliente, então não citam o provedor
// por dentro (URL, status, corpo); o detalhe técnico fica no log.

export class WeatherProviderUnavailableError extends DomainError {
  readonly code = 'weather-provider-unavailable';

  constructor() {
    super('The weather provider is unavailable. Try again later.');
  }
}

export class WeatherProviderRateLimitedError extends DomainError {
  readonly code = 'weather-provider-rate-limited';

  constructor(retryAfterSeconds: number) {
    super('The weather provider is receiving too many requests. Try again later.', {
      retryAfterSeconds,
    });
  }
}

export class WeatherProviderTimeoutError extends DomainError {
  readonly code = 'weather-provider-timeout';

  constructor() {
    super('The weather provider did not answer in time. Try again later.');
  }
}
