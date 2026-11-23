import {
  applyDecorators,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard, type ThrottlerLimitDetail } from '@nestjs/throttler';
import { ApiProblemResponse } from './api-problem-response';

export const RATE_LIMIT_WINDOW_MS = 60_000;

// Requisições por cliente (IP) e por rota a cada janela. Escrita e previsão são mais rígidas: escrita
// passa pela checagem de duplicidade e pela trava por categoria, e cada previsão fora do cache gasta
// a cota do Open-Meteo, que é compartilhada por todos os clientes.
export const RATE_LIMITS = {
  read: 100,
  write: 20,
  forecast: 30,
} as const;

export function rateLimitDetail(limit: number): string {
  return `This operation allows ${String(limit)} requests per minute per client. Try again later.`;
}

export class RateLimitExceededException extends HttpException {
  constructor(
    limit: number,
    readonly retryAfterSeconds: number,
  ) {
    super(rateLimitDetail(limit), HttpStatus.TOO_MANY_REQUESTS);
  }
}

// O guard padrão lança um ThrottlerException só com a mensagem; aqui o tempo de espera segue junto
// para o filtro devolver o Retry-After e o retryAfterSeconds, no mesmo formato do 503 da previsão.
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  protected override throwThrottlingException(
    _context: ExecutionContext,
    { limit, timeToBlockExpire }: ThrottlerLimitDetail,
  ): Promise<void> {
    return Promise.reject(new RateLimitExceededException(limit, timeToBlockExpire));
  }
}

// Aplica o limite à rota e documenta o 429 no OpenAPI.
export function RateLimit(limit: number): MethodDecorator & ClassDecorator {
  return applyDecorators(
    Throttle({ default: { limit, ttl: RATE_LIMIT_WINDOW_MS } }),
    ApiProblemResponse(
      HttpStatus.TOO_MANY_REQUESTS,
      rateLimitDetail(limit),
      { retryAfterSeconds: 42 },
      {
        'Retry-After': {
          description: 'Seconds to wait before trying again.',
          schema: { type: 'integer', example: 42 },
        },
      },
    ),
  );
}
