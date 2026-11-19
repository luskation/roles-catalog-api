import {
  BadRequestException,
  Injectable,
  type NestMiddleware,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { json, type NextFunction, type Request, type RequestHandler, type Response } from 'express';

export const BODY_LIMIT = '10kb';

const METHODS_WITH_BODY = new Set(['POST', 'PUT', 'PATCH']);

const parseJson: RequestHandler = json({
  limit: BODY_LIMIT,
  type: 'application/json',
  strict: true,
});

// O body-parser marca os erros dele com `type`; qualquer outro erro passa sem mudança.
function toHttpException(error: unknown): unknown {
  const type = (error as { type?: unknown } | null)?.type;

  switch (type) {
    // A mensagem do parser cita o body recebido, por isso nunca é repassada.
    case 'entity.parse.failed':
      return new BadRequestException('Request body is not valid JSON.');
    case 'entity.too.large':
      return new PayloadTooLargeException('Request body must not exceed 10 KB.');
    case 'charset.unsupported':
    case 'encoding.unsupported':
      return new UnsupportedMediaTypeException('Unsupported request body encoding.');
    default:
      return error;
  }
}

// Registrado pelo consumer de middleware do Nest, depois do logger, para que bodies recusados (413, 415, JSON malformado) também apareçam no log de acesso.
@Injectable()
export class JsonBodyMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    // `req.is` devolve null quando não há body e false quando o tipo é outro.
    if (METHODS_WITH_BODY.has(req.method) && req.is('application/json') === false) {
      next(new UnsupportedMediaTypeException('Content-Type must be application/json.'));
      return;
    }

    parseJson(req, res, (error?: unknown) => {
      next(error === undefined ? undefined : toHttpException(error));
    });
  }
}
