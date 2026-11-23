import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { Request, Response } from 'express';
import { DomainError } from '../domain/domain-error';
import { allowedMethods } from './allowed-methods';
import { DOMAIN_ERROR_MAPPINGS, type DomainErrorMappings } from './domain-error-mappings';
import {
  BLANK_TYPE,
  PROBLEM_JSON,
  type Problem,
  type ProblemDetails,
  problemTypeFor,
  statusTitle,
} from './problem-details';
import { RateLimitExceededException } from './rate-limit';
import { requestIdOf } from './request-id';
import { RequestValidationException } from './validation-errors';

const INTERNAL_ERROR_DETAIL = 'An unexpected error occurred.';

function generic(status: number, detail: string): Problem {
  return { type: BLANK_TYPE, title: statusTitle(status), status, detail };
}

function httpExceptionDetail(exception: HttpException): string {
  const response = exception.getResponse();
  if (typeof response === 'string') return response;

  const { message } = response as { message?: unknown };
  if (typeof message === 'string') return message;
  if (Array.isArray(message)) return message.map(String).join('; ');
  return exception.message;
}

// Transforma todo erro numa resposta `application/problem+json` (RFC 9457). Só o detail de erros 4xx chega ao cliente; o resto vira um 500 genérico e vai para o log.

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  constructor(
    private readonly adapterHost: HttpAdapterHost,
    @Inject(DOMAIN_ERROR_MAPPINGS) private readonly mappings: DomainErrorMappings,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const problem = this.toProblem(exception, request, response);

    if (problem.status >= 500) {
      this.logger.error(exception instanceof Error ? exception : String(exception));
    }

    if (response.headersSent) return;

    const body: ProblemDetails = { ...problem, instance: requestIdOf(request) };
    response.status(problem.status).setHeader('Content-Type', PROBLEM_JSON);
    response.send(JSON.stringify(body));
  }

  private toProblem(exception: unknown, request: Request, response: Response): Problem {
    if (exception instanceof DomainError) {
      return this.fromDomainError(exception, response);
    }

    if (exception instanceof RequestValidationException) {
      return { ...generic(HttpStatus.BAD_REQUEST, exception.message), errors: exception.errors };
    }

    if (exception instanceof RateLimitExceededException) {
      response.setHeader('Retry-After', String(exception.retryAfterSeconds));
      return {
        ...generic(HttpStatus.TOO_MANY_REQUESTS, exception.message),
        retryAfterSeconds: exception.retryAfterSeconds,
      };
    }

    if (exception instanceof HttpException) {
      return this.fromHttpException(exception, request, response);
    }

    return generic(HttpStatus.INTERNAL_SERVER_ERROR, INTERNAL_ERROR_DETAIL);
  }

  private fromDomainError(error: DomainError, response: Response): Problem {
    const mapping = this.mappings[error.code];

    if (mapping === undefined) {
      this.logger.error(`No HTTP mapping for domain error code "${error.code}"`);
      return generic(HttpStatus.INTERNAL_SERVER_ERROR, INTERNAL_ERROR_DETAIL);
    }

    // Convenção: um erro de domínio com retryAfterSeconds diz quando o cliente pode tentar de novo.
    const { retryAfterSeconds } = error.details;
    if (typeof retryAfterSeconds === 'number') {
      response.setHeader('Retry-After', String(retryAfterSeconds));
    }

    return {
      ...error.details,
      type: mapping.generic ? BLANK_TYPE : problemTypeFor(error.code),
      title: mapping.title,
      status: mapping.status,
      detail: error.message,
    };
  }

  private fromHttpException(
    exception: HttpException,
    request: Request,
    response: Response,
  ): Problem {
    if (exception instanceof NotFoundException) {
      const allowed = allowedMethods(this.adapterHost.httpAdapter.getInstance(), request.path);

      // O caminho existe com outros métodos: o cliente errou o verbo, não a URL.
      if (allowed.length > 0 && !allowed.includes(request.method)) {
        response.setHeader('Allow', allowed.join(', '));
        return generic(
          HttpStatus.METHOD_NOT_ALLOWED,
          `Method ${request.method} is not allowed on this resource.`,
        );
      }
    }

    const status = exception.getStatus();

    if (status >= 500) {
      return generic(status, INTERNAL_ERROR_DETAIL);
    }

    return generic(status, httpExceptionDetail(exception));
  }
}
