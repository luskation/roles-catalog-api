import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Params } from 'nestjs-pino';
import type { Env } from '../config/env.schema';

export function loggerOptions(level: Env['LOG_LEVEL']): Params {
  return {
    pinoHttp: {
      level,
      // O id já foi definido pelo requestIdMiddleware, que roda antes do logger.
      genReqId: (req: IncomingMessage) => req.id,
      // Só ids e status: headers e body nunca entram no log.
      serializers: {
        req: (req: { id: unknown; method: unknown; url: unknown }) => ({
          id: req.id,
          method: req.method,
          url: req.url,
        }),
        res: (res: { statusCode: unknown }) => ({ statusCode: res.statusCode }),
      },
      redact: {
        paths: ['req.headers.authorization', 'req.headers.cookie', 'MONGODB_URI', '*.MONGODB_URI'],
        censor: '[Redacted]',
      },
      customLogLevel: (_req: IncomingMessage, res: ServerResponse, error?: Error) => {
        if (error !== undefined || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
      transport: process.stdout.isTTY
        ? { target: 'pino-pretty', options: { singleLine: true, ignore: 'pid,hostname' } }
        : undefined,
    },
  };
}
