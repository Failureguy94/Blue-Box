import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { appendFileSync } from 'fs';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const rawResponse =
      exception instanceof HttpException
        ? exception.getResponse()
        : 'Internal server error';

    // Nest HttpException.getResponse() is often `{ statusCode, message, error }`.
    // Expose only the inner `message` (string | string[]) so clients do not
    // stringify the whole object as "[object Object]".
    const message = this.clientMessage(rawResponse);

    this.logger.error(
      `Http Status: ${status} Error Message: ${JSON.stringify(rawResponse)} Path: ${request.method} ${request.url}`,
      // The client only ever sees "Internal server error" for a non-HTTP
      // exception, so without the stack here a 500 is undebuggable.
      exception instanceof HttpException
        ? undefined
        : ((exception as Error)?.stack ?? String(exception)),
    );

    // #region agent log
    try {
      appendFileSync(
        '/home/sarthak/Blue-Box/.cursor/debug-a8f14c.log',
        JSON.stringify({
          sessionId: 'a8f14c',
          runId: 'pre-fix',
          hypothesisId: 'D',
          location: 'all-exceptions.filter.ts:catch',
          message: 'exception filter',
          data: {
            status,
            method: request.method,
            url: request.url,
            messageType: typeof message,
            messageIsObject: Array.isArray(message)
              ? false
              : typeof message === 'object' && message !== null,
            clientMessagePreview: JSON.stringify(message).slice(0, 250),
            runId: 'post-fix',
            isHttpException: exception instanceof HttpException,
            errName: (exception as Error)?.name,
          },
          timestamp: Date.now(),
        }) + '\n',
      );
    } catch {
      /* ignore debug I/O */
    }
    // #endregion

    response.status(status).json({
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
      message,
    });
  }

  private clientMessage(raw: string | object): string | string[] {
    if (typeof raw === 'string') {
      return raw;
    }
    if (raw && typeof raw === 'object' && 'message' in raw) {
      const inner = raw.message;
      if (typeof inner === 'string' || Array.isArray(inner)) {
        return inner;
      }
    }
    return 'Internal server error';
  }
}
