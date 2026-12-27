import type { ApiErrorCode, ApiErrorDetail } from "../../../types/api.ts";

export interface AppErrorOptions {
  statusCode: number;
  code: ApiErrorCode;
  message: string;
  details?: ApiErrorDetail[];
  cause?: unknown;
}

/**
 * Base application error mapped cleanly to structured HTTP API responses.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ApiErrorCode;
  readonly details?: ApiErrorDetail[];
  override readonly cause?: unknown;

  constructor(options: AppErrorOptions) {
    super(options.message);
    this.name = new.target.name;
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.details = options.details;
    this.cause = options.cause;
  }
}

export class BadRequestError extends AppError {
  constructor(
    message = "Bad request.",
    details?: ApiErrorDetail[],
    cause?: unknown,
  ) {
    super({
      statusCode: 400,
      code: "BAD_REQUEST",
      message,
      details,
      cause,
    });
  }
}

export class ValidationError extends AppError {
  constructor(
    message = "Request validation failed.",
    details?: ApiErrorDetail[],
    cause?: unknown,
  ) {
    super({
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message,
      details,
      cause,
    });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication is required.", cause?: unknown) {
    super({
      statusCode: 401,
      code: "UNAUTHORIZED",
      message,
      cause,
    });
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = "You do not have permission to perform this action.",
    cause?: unknown,
  ) {
    super({
      statusCode: 403,
      code: "FORBIDDEN",
      message,
      cause,
    });
  }
}

export class NotFoundError extends AppError {
  constructor(message = "The requested resource was not found.", cause?: unknown) {
    super({
      statusCode: 404,
      code: "NOT_FOUND",
      message,
      cause,
    });
  }
}

export class ConflictError extends AppError {
  constructor(
    message = "The request conflicts with existing data.",
    details?: ApiErrorDetail[],
    cause?: unknown,
  ) {
    super({
      statusCode: 409,
      code: "CONFLICT",
      message,
      details,
      cause,
    });
  }
}

export class UnprocessableEntityError extends AppError {
  constructor(
    message = "The request could not be processed.",
    details?: ApiErrorDetail[],
    cause?: unknown,
  ) {
    super({
      statusCode: 422,
      code: "UNPROCESSABLE_ENTITY",
      message,
      details,
      cause,
    });
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(
    message = "The requested service is currently unavailable.",
    cause?: unknown,
  ) {
    super({
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
      message,
      cause,
    });
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
