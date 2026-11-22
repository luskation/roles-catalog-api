import { type MiddlewareConsumer, Module, type NestModule, RequestMethod } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import type { Env } from '../config/env.schema';
import { DOMAIN_ERROR_MAPPINGS, domainErrorMappings } from './domain-error-mappings';
import { JsonBodyMiddleware } from './json-body.middleware';
import { loggerOptions } from './logger.options';
import { ProblemDetailsFilter } from './problem-details.filter';
import { RATE_LIMIT_WINDOW_MS, RATE_LIMITS, RateLimitGuard } from './rate-limit';
import { ZodValidationPipe } from './zod-validation.pipe';

@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        loggerOptions(config.get('LOG_LEVEL', { infer: true })),
    }),
    // Contagem em memória, por instância. O limite padrão vale para rota sem @RateLimit; os headers
    // X-RateLimit-* ficam desligados, só o 429 diz quando tentar de novo (Retry-After).
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: RATE_LIMIT_WINDOW_MS, limit: RATE_LIMITS.read }],
      setHeaders: false,
    }),
  ],
  providers: [
    { provide: DOMAIN_ERROR_MAPPINGS, useValue: domainErrorMappings },
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_GUARD, useClass: RateLimitGuard },
  ],
})
export class HttpModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(JsonBodyMiddleware).forRoutes({ path: '*path', method: RequestMethod.ALL });
  }
}
