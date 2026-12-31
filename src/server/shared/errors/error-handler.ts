import { unstable_rethrow } from "next/navigation";
import { AuthUserNameError } from "../../../lib/auth-user-name.ts";
import type {
  ApiErrorDetail,
  ApiErrorResponse,
  ApiSuccessResponse,
} from "../../../types/api.ts";
import { logger } from "../logger/index.ts";
import {
  AppError,
  BadRequestError,
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
  isAppError,
} from "./app-error.ts";

interface PrismaLikeError {
  name?: unknown;
  code?: unknown;
  message?: unknown;
  meta?: {
    target?: unknown;
    code?: unknown;
    driverAdapterError?: {
      cause?: {
        code?: unknown;
        constraint?: unknown;
        message?: unknown;
      };
    };
  };
}

function extractPgErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }

  const candidate = error as PrismaLikeError;
  if (typeof candidate.code === "string" && /^\d{5}$/.test(candidate.code)) {
    return candidate.code;
  }

  const driverCode = candidate.meta?.driverAdapterError?.cause?.code;
  if (typeof driverCode === "string" && /^\d{5}$/.test(driverCode)) {
    return driverCode;
  }

  if (typeof candidate.meta?.code === "string" && /^\d{5}$/.test(candidate.meta.code)) {
    return candidate.meta.code;
  }

  return undefined;
}

function isPrismaKnownError(error: unknown): error is PrismaLikeError & { code: string } {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const candidate = error as PrismaLikeError;
  return (
    typeof candidate.code === "string" &&
    candidate.code.startsWith("P") &&
    (candidate.name === "PrismaClientKnownRequestError" ||
      candidate.code === "P2002" ||
      candidate.code === "P2003" ||
      candidate.code === "P2010" ||
      candidate.code === "P2024" ||
      candidate.code === "P2025" ||
      candidate.code === "P2034")
  );
}

function extractTargetDetails(meta: PrismaLikeError["meta"]): ApiErrorDetail[] | undefined {
  if (!meta || !Array.isArray(meta.target)) {
    return undefined;
  }

  const fields = meta.target.filter((entry): entry is string => typeof entry === "string");
  if (fields.length === 0) {
    return undefined;
  }

  return fields.map((field) => ({
    field,
    message: `${field} must be unique.`,
    code: "UNIQUE_VIOLATION",
  }));
}

/**
 * Normalizes domain, validation, Prisma, and unexpected errors into an AppError.
 */
export function mapErrorToAppError(error: unknown): AppError {
  if (isAppError(error)) {
    return error;
  }

  if (error instanceof AuthUserNameError) {
    return new ValidationError(
      error.message,
      [{ field: "name", message: error.message, code: "INVALID_NAME" }],
      error,
    );
  }

  const pgCode = extractPgErrorCode(error);
  if (pgCode === "23514") {
    return new ConflictError(
      "Operation violates an inventory or quantity integrity constraint.",
      undefined,
      error,
    );
  }
  if (pgCode === "23505") {
    return new ConflictError(
      "A record with the same unique value already exists.",
      undefined,
      error,
    );
  }
  if (pgCode === "40001") {
    return new ConflictError(
      "A concurrent transaction conflict occurred. Please retry.",
      undefined,
      error,
    );
  }

  if (isPrismaKnownError(error)) {
    switch (error.code) {
      case "P2002":
        return new ConflictError(
          "A record with the same unique value already exists.",
          extractTargetDetails(error.meta),
          error,
        );
      case "P2003":
        return new ConflictError(
          "The operation violates a record relationship constraint.",
          undefined,
          error,
        );
      case "P2034":
        return new ConflictError(
          "A concurrent transaction conflict occurred. Please retry.",
          undefined,
          error,
        );
      case "P2025":
        return new NotFoundError("The requested record was not found.", error);
      case "P2024":
        return new ServiceUnavailableError(
          "Database connection pool timed out. Please try again.",
          error,
        );
      default:
        break;
    }
  }

  if (error instanceof SyntaxError) {
    return new BadRequestError("Invalid JSON request body.", undefined, error);
  }

  return new AppError({
    statusCode: 500,
    code: "INTERNAL_ERROR",
    message: "An unexpected internal error occurred.",
    cause: error,
  });
}

export function apiSuccess<T, M = undefined>(
  data: T,
  init?: { status?: number; meta?: M; headers?: HeadersInit },
): Response {
  const body: ApiSuccessResponse<T, M> =
    init?.meta !== undefined
      ? { ok: true, data, meta: init.meta }
      : { ok: true, data };

  return Response.json(body, {
    status: init?.status ?? 200,
    headers: init?.headers,
  });
}

export function apiError(error: unknown): Response {
  const appError = mapErrorToAppError(error);

  if (appError.statusCode >= 500) {
    logger.error("Unhandled API error", {
      code: appError.code,
      statusCode: appError.statusCode,
      cause: appError.cause ?? appError,
    });
  }

  const body: ApiErrorResponse = {
    ok: false,
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details && appError.details.length > 0
        ? { details: appError.details }
        : {}),
    },
  };

  return Response.json(body, { status: appError.statusCode });
}

export function withErrorHandler<Args extends unknown[]>(
  handler: (...args: Args) => Promise<Response> | Response,
): (...args: Args) => Promise<Response> {
  return async (...args: Args): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (error) {
      unstable_rethrow(error);
      return apiError(error);
    }
  };
}
