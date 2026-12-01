import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { ServiceError } from '../../application/errors/service-error';
import type { ServiceErrorCode } from '../../application/errors/service-error';
import {
  DuplicateUsernameError,
  InvalidUserError,
} from '../../domain/errors/user.errors';

const errors: Record<ServiceErrorCode, { status: number; message: string }> = {
  VALIDATION_ERROR: { status: 400, message: 'Request validation failed' },
  INVALID_CREDENTIALS: { status: 401, message: 'Invalid username or password' },
  UNAUTHORIZED: { status: 401, message: 'Authentication required' },
  ACCOUNT_LOCKED: { status: 403, message: 'Account is locked' },
  FORBIDDEN: { status: 403, message: 'Access denied' },
  USER_NOT_FOUND: { status: 404, message: 'User not found' },
  USERNAME_ALREADY_EXISTS: { status: 409, message: 'Username already exists' },
  DEPENDENCY_UNAVAILABLE: { status: 503, message: 'Dependency unavailable' },
};

function getErrorCode(exception: unknown): ServiceErrorCode | undefined {
  if (exception instanceof ServiceError) return exception.code;
  if (exception instanceof InvalidUserError) return 'VALIDATION_ERROR';
  if (exception instanceof DuplicateUsernameError)
    return 'USERNAME_ALREADY_EXISTS';
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const applicationCode = getErrorCode(exception);
    if (applicationCode) {
      const { status, message } = errors[applicationCode];
      response
        .status(status)
        .json({ error: { code: applicationCode, message, details: null } });
      return;
    }

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    let code =
      status === 400
        ? 'VALIDATION_ERROR'
        : status === 404
          ? 'NOT_FOUND'
          : 'HTTP_ERROR';
    let message = 'Request failed';
    let details: Record<string, unknown> | null = null;

    if (status >= 500) {
      code = 'INTERNAL_SERVER_ERROR';
      message = 'Internal server error';
    } else if (exception instanceof HttpException) {
      const body = exception.getResponse();
      if (typeof body === 'string') message = body;
      else {
        const value = body as { message?: unknown };
        if (typeof value.message === 'string') message = value.message;
        else if (Array.isArray(value.message)) {
          message = 'Request validation failed';
          details = {
            messages: value.message.filter(
              (item): item is string => typeof item === 'string',
            ),
          };
        }
      }
    }

    // Unknown errors are redacted so SQL, stack traces and secrets never cross HTTP.
    response.status(status).json({ error: { code, message, details } });
  }
}
