import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Params } from 'nestjs-pino';
import type { Env } from '../config/env.schema';

// O pino-pretty só é instalado em desenvolvimento. Na imagem Docker, por exemplo, ele não existe, e
// pedir o transport mesmo assim derrubava a API no boot. Quando ele falta, o log sai em JSON mesmo.
function prettyAvailable(): boolean {
  try {
    require.resolve('pino-pretty');
    return true;
  } catch {
    return false;
  }
}

export function loggerOptions(
  level: Env['LOG_LEVEL'],
  pretty: boolean = process.stdout.isTTY && prettyAvailable(),
): Params {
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
      transport: pretty
        ? { target: 'pino-pretty', options: { singleLine: true, ignore: 'pid,hostname' } }
        : undefined,
    },
  };
}
