import { type ArgumentMetadata, Injectable, type PipeTransform } from '@nestjs/common';
import { isZodDto } from 'nestjs-zod/dto';
import { ZodType } from 'zod';
import { RequestValidationException, toValidationErrors } from './validation-errors';

// Valida todo parâmetro criado com `createZodDto`. Este sabe se o valor veio do body ou da URL, o que decide entre `pointer` e `parameter` no erro.
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    const { metatype, type } = metadata;

    if (!isZodDto(metatype) || type === 'custom') {
      return value;
    }

    // O nestjs-zod também aceita schemas do Zod 3, mesmo este projeto só usando Zod 4.
    if (!(metatype.schema instanceof ZodType)) {
      throw new TypeError(`${metatype.name} must be created from a Zod 4 schema`);
    }

    const result = metatype.schema.safeParse(value);

    if (result.success) {
      return result.data;
    }

    throw new RequestValidationException(toValidationErrors(type, result.error.issues));
  }
}
