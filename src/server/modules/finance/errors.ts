import { FinanceAuthError } from "./auth";
import { CreditPolicyError } from "./credit-policy";

export class FinanceServiceError extends Error {
  readonly status: 400 | 401 | 403 | 404 | 409 | 422 | 503;
  readonly code: string;

  constructor(
    status: 400 | 401 | 403 | 404 | 409 | 422 | 503,
    code: string,
    message: string,
  ) {
    super(message);
    this.name = "FinanceServiceError";
    this.status = status;
    this.code = code;
  }
}

export function financeErrorResponse(error: unknown): Response {
  if (error instanceof FinanceAuthError) {
    return Response.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }
  if (error instanceof FinanceServiceError || error instanceof CreditPolicyError) {
    return Response.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }
  // Map Prisma known constraint errors safely without leaking raw SQL
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = String((error as { code?: unknown }).code);
    if (code === "P2002") {
      return Response.json(
        {
          error: "A duplicate record already exists for this constraint.",
          code: "CONFLICT_DUPLICATE",
        },
        { status: 409 },
      );
    }
    if (code === "P2003") {
      return Response.json(
        {
          error: "Referenced record not found in this organization.",
          code: "FOREIGN_KEY_VIOLATION",
        },
        { status: 400 },
      );
    }
  }
  return Response.json(
    { error: "Internal server error", code: "INTERNAL_ERROR" },
    { status: 500 },
  );
}
