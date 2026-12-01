import { Catch, ArgumentsHost, ExceptionFilter, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ErrorPayload } from '@/common/errors/app-error';
import { logError, normalizeError } from '@/common/errors/error.utils';

/**
 * Global exception filter — the single chokepoint for every error that leaves
 * the API. All normalization lives in `error.utils.ts` so raw Prisma/database/
 * provider internals can never reach a client. The full diagnostic detail is
 * always recorded in the server logs.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<
      Request & { user?: { id?: string; email?: string } }
    >();

    const normalized = normalizeError(exception);

    logError(this.logger, `${request.method} ${request.url}`, exception, {
      userId: request.user?.id,
    });

    const payload: ErrorPayload = {
      success: false,
      error: {
        statusCode: normalized.statusCode,
        message: normalized.message,
        error: normalized.error,
        timestamp: new Date().toISOString(),
        path: request.url,
        ...(normalized.code !== undefined && { code: normalized.code }),
        ...(normalized.details !== undefined && {
          details: normalized.details,
        }),
        ...(normalized.i18nKey !== undefined && {
          i18nKey: normalized.i18nKey,
        }),
        ...(normalized.debugMessage !== undefined && {
          debugMessage: normalized.debugMessage,
        }),
      },
    };

    response.status(normalized.statusCode).json(payload);
  }
}
