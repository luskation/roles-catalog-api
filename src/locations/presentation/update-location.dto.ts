import { createZodDto } from 'nestjs-zod';
import { NON_EMPTY_RULE } from '../../shared/http/validation-messages';
import { createLocationSchema } from './create-location.dto';

// Os mesmos campos e validações do cadastro, todos opcionais. A coordenada continua indo inteira ({ lat, lon }).
export const updateLocationSchema = createLocationSchema
  .partial()
  .strict()
  .refine((changes) => Object.keys(changes).length > 0, {
    params: { rule: NON_EMPTY_RULE },
    // Só checa se o resto passou: um body só com campos desconhecidos (ex.: { "id": ... }) já recebe "Unknown field." e não deve ganhar também um "vazio" por eles terem sido descartados.
    when: (payload) => payload.issues.length === 0,
  })
  .meta({ description: 'Only the fields to change; at least one.', minProperties: 1 });

export class UpdateLocationDto extends createZodDto(updateLocationSchema) {}
