import { STATUS_CODES } from 'node:http';

export const PROBLEM_JSON = 'application/problem+json; charset=utf-8';

// Problemas genéricos (validação, 404, 500...) não têm type próprio.
export const BLANK_TYPE = 'about:blank';

const ERROR_CATALOG_URL = 'https://github.com/luskation/roles-catalog-api/blob/main/docs/errors.md';

export type ValidationErrorItem =
  | { pointer: string; detail: string; min?: number; max?: number }
  | { parameter: string; detail: string; min?: number; max?: number };

// Problem details antes de receber o request id. Chaves extras são extensões da RFC 9457.
export interface Problem {
  type: string;
  title: string;
  status: number;
  detail: string;
  errors?: readonly ValidationErrorItem[];
  [extension: string]: unknown;
}

export interface ProblemDetails extends Problem {
  instance: string;
}

export function problemTypeFor(code: string): string {
  return `${ERROR_CATALOG_URL}#${code}`;
}

export function statusTitle(status: number): string {
  return STATUS_CODES[status] ?? 'Error';
}
