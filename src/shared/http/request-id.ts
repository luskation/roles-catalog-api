import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
// Traz a tipagem de `IncomingMessage.id` usada em toda a camada HTTP.
import type {} from 'pino-http';

export const REQUEST_ID_HEADER = 'X-Request-Id';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Reaproveita o X-Request-Id do cliente quando é UUID, para rastrear a requisição entre sistemas.

export function resolveRequestId(header: string | string[] | undefined): string {
  return typeof header === 'string' && UUID.test(header) ? header : randomUUID();
}

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  req.id = resolveRequestId(req.headers['x-request-id']);
  res.setHeader(REQUEST_ID_HEADER, req.id);
  next();
}

// O id definido pelo `requestIdMiddleware`; o pino-http tipa como string | number | object.
export function requestIdOf(req: Request): string {
  return typeof req.id === 'string' ? req.id : '';
}
