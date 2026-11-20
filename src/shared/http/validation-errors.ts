import { BadRequestException } from '@nestjs/common';
import type { z } from 'zod';
import type { ValidationErrorItem } from './problem-details';
import { describeIssue, UNKNOWN_FIELD } from './validation-messages';

export type ValidationSource = 'body' | 'query' | 'param';

export class RequestValidationException extends BadRequestException {
  constructor(readonly errors: readonly ValidationErrorItem[]) {
    super('The request contains invalid fields.');
  }
}

// RFC 6901: "~" e "/" dentro de um segmento precisam ser escapados.
function toJsonPointer(path: readonly PropertyKey[]): string {
  return path
    .map((segment) => `/${String(segment).replaceAll('~', '~0').replaceAll('/', '~1')}`)
    .join('');
}

function locate(source: ValidationSource, path: readonly PropertyKey[]): ValidationErrorItem {
  // Query e parâmetros de rota são planos, então o primeiro segmento é o nome do parâmetro.
  return source === 'body'
    ? { pointer: toJsonPointer(path), detail: '' }
    : { parameter: String(path[0] ?? ''), detail: '' };
}

function bounds(issue: z.core.$ZodIssue): Pick<ValidationErrorItem, 'min' | 'max'> {
  if (issue.code === 'too_small') return { min: Number(issue.minimum) };
  if (issue.code === 'too_big') return { max: Number(issue.maximum) };
  return {};
}

// Converte as issues do Zod na lista pública `errors`. As issues cruas nunca são expostas: têm formato interno e, em alguns casos, o valor recebido.
// O schema validado entra para a mensagem poder citar os dois limites de um campo.
export function toValidationErrors(
  source: ValidationSource,
  schema: z.ZodType,
  issues: readonly z.core.$ZodIssue[],
): ValidationErrorItem[] {
  return issues.flatMap((issue): ValidationErrorItem[] => {
    // O `.strict()` junta as chaves desconhecidas numa issue só; separa para cada uma ter local.
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({
        ...locate(source, [...issue.path, key]),
        detail: UNKNOWN_FIELD,
      }));
    }

    return [
      { ...locate(source, issue.path), detail: describeIssue(issue, schema), ...bounds(issue) },
    ];
  });
}
