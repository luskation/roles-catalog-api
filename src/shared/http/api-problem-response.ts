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

const PROBLEM_MEDIA_TYPE = PROBLEM_JSON.split(';')[0] ?? PROBLEM_JSON;

function problemExample(
  status: number,
  detail: string,
  fields: Record<string, unknown>,
): Record<string, unknown> {
  return {
    type: 'about:blank',
    title: statusTitle(status),
    status,
    detail,
    instance: '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f',
    ...fields,
  };
}

// Documenta uma resposta de erro em application/problem+json com um exemplo. Os campos extras de cada erro de negócio aparecem no próprio exemplo.

export function ApiProblemResponse(
  status: number,
  description: string,
  example: Record<string, unknown> = {},
  headers: HeadersObject = {},
): MethodDecorator & ClassDecorator {
  return applyDecorators(
    ApiResponse({
      status,
      description,
      headers: { ...REQUEST_ID_RESPONSE_HEADER, ...headers },
      content: {
        [PROBLEM_MEDIA_TYPE]: {
          schema: problemSchema,
          example: problemExample(status, description, example),
        },
      },
    }),
  );
}

export interface ProblemExample {
  summary: string;
  detail: string;
  fields: Record<string, unknown>;
}

// Mesmo formato, para um status que vem de mais de um erro (ex.: 409 por duplicidade ou por limite diário). Um ApiResponse por status sobrescreveria o anterior, então os casos viram exemplos nomeados.
export function ApiProblemExamplesResponse(
  status: number,
  description: string,
  examples: Readonly<Record<string, ProblemExample>>,
  headers: HeadersObject = {},
): MethodDecorator & ClassDecorator {
  return applyDecorators(
    ApiResponse({
      status,
      description,
      headers: { ...REQUEST_ID_RESPONSE_HEADER, ...headers },
      content: {
        [PROBLEM_MEDIA_TYPE]: {
          schema: problemSchema,
          examples: Object.fromEntries(
            Object.entries(examples).map(([name, { summary, detail, fields }]) => [
              name,
              { summary, value: problemExample(status, detail, fields) },
            ]),
          ),
        },
      },
    }),
  );
}
