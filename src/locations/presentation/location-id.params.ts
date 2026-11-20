import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

// Id malformado vira 400 aqui, antes de consultar o banco; um UUID válido que não existe vira 404.
export const locationIdParamsSchema = z
  .object({
    // UUID não diferencia maiúsculas (RFC 9562), mas o id é guardado em minúsculas pelo randomUUID().
    id: z.uuid().toLowerCase().meta({ example: '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f' }),
  })
  .strict();

export class LocationIdParamsDto extends createZodDto(locationIdParamsSchema) {}
