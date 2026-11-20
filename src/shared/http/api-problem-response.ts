import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import type { HeadersObject, SchemaObject } from '@nestjs/swagger';
import { PROBLEM_JSON, statusTitle } from './problem-details';
import { REQUEST_ID_HEADER } from './request-id';

// O middleware de request id devolve este header em toda resposta, de sucesso ou de erro.
export const REQUEST_ID_RESPONSE_HEADER: HeadersObject = {
  [REQUEST_ID_HEADER]: {
    description: 'Request id, also in error `instance`.',
    schema: { type: 'string', format: 'uuid' },
  },
};

const problemSchema: SchemaObject = {
  type: 'object',
  required: ['type', 'title', 'status', 'detail', 'instance'],
  properties: {
    type: { type: 'string', description: 'Link to the error catalog, or about:blank.' },
    title: { type: 'string' },
    status: { type: 'integer' },
    detail: { type: 'string' },
    instance: { type: 'string', format: 'uuid', description: 'Same value as X-Request-Id.' },
    errors: {
      type: 'array',
      description: 'Present on validation errors (400).',
      items: {
        type: 'object',
        properties: {
          pointer: { type: 'string', description: 'JSON Pointer to the body field.' },
          parameter: { type: 'string', description: 'Name of the query or path parameter.' },
          detail: { type: 'string' },
          min: { type: 'number' },
          max: { type: 'number' },
        },
      },
    },
  },
  additionalProperties: true,
};

// Documenta uma resposta de erro em application/problem+json com um exemplo. Os campos extras de cada erro de negócio aparecem no próprio exemplo.

export function ApiProblemResponse(
  status: number,
  description: string,
  example: Record<string, unknown> = {},
): MethodDecorator & ClassDecorator {
  return applyDecorators(
    ApiResponse({
      status,
      description,
      headers: REQUEST_ID_RESPONSE_HEADER,
      content: {
        [PROBLEM_JSON.split(';')[0] ?? PROBLEM_JSON]: {
          schema: problemSchema,
          example: {
            type: 'about:blank',
            title: statusTitle(status),
            status,
            detail: description,
            instance: '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f',
            ...example,
          },
        },
      },
    }),
  );
}
