import type { PaginatedResult, PaginationMeta, PaginationParams } from "../../../types/api.ts";
import { ValidationError } from "../errors/app-error.ts";

export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

function isRequestObject(value: unknown): value is Request {
  return typeof Request !== "undefined" && value instanceof Request;
}

function extractRawPagination(
  input?:
    | Request
    | URL
    | URLSearchParams
    | { page?: unknown; pageSize?: unknown; limit?: unknown },
): { rawPage: unknown; rawPageSize: unknown } {
  if (!input) {
    return { rawPage: undefined, rawPageSize: undefined };
  }

  if (
    input instanceof URLSearchParams ||
    input instanceof URL ||
    isRequestObject(input)
  ) {
    const params =
      input instanceof URLSearchParams
        ? input
        : input instanceof URL
          ? input.searchParams
          : new URL(input.url).searchParams;
    return {
      rawPage: params.get("page") ?? undefined,
      rawPageSize: params.get("pageSize") ?? params.get("limit") ?? undefined,
    };
  }

  return {
    rawPage: input.page,
    rawPageSize: input.pageSize ?? input.limit,
  };
}

function parsePositiveInteger(
  raw: unknown,
  fallback: number,
  field: string,
  max?: number,
): number {
  if (raw === undefined || raw === null || raw === "") {
    return fallback;
  }

  const parsed = typeof raw === "string" ? Number(raw.trim()) : raw;
  if (typeof parsed !== "number" || !Number.isInteger(parsed) || parsed < 1) {
    throw new ValidationError("Invalid pagination parameters.", [
      {
        field,
        message: `${field} must be a positive integer.`,
        code: "INVALID_PAGINATION",
      },
    ]);
  }

  if (max !== undefined && parsed > max) {
    throw new ValidationError("Invalid pagination parameters.", [
      {
        field,
        message: `${field} must be at most ${max}.`,
        code: "INVALID_PAGINATION",
      },
    ]);
  }

  return parsed;
}

export function parsePaginationParams(
  input?:
    | Request
    | URL
    | URLSearchParams
    | { page?: unknown; pageSize?: unknown; limit?: unknown },
): PaginationParams {
  const { rawPage, rawPageSize } = extractRawPagination(input);
  const page = parsePositiveInteger(rawPage, DEFAULT_PAGE, "page");
  const pageSize = parsePositiveInteger(
    rawPageSize,
    DEFAULT_PAGE_SIZE,
    "pageSize",
    MAX_PAGE_SIZE,
  );

  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    take: pageSize,
  };
}

export function buildPaginationMeta(
  total: number,
  page: number,
  pageSize: number,
): PaginationMeta {
  const safeTotal = Math.max(0, total);
  const totalPages = safeTotal === 0 ? 0 : Math.ceil(safeTotal / pageSize);

  return {
    page,
    pageSize,
    total: safeTotal,
    totalPages,
    hasNextPage: totalPages > 0 && page < totalPages,
    hasPreviousPage: page > 1 && totalPages > 0,
  };
}

export function createPaginatedResult<T>(
  items: T[],
  total: number,
  params: Pick<PaginationParams, "page" | "pageSize">,
): PaginatedResult<T> {
  return {
    items,
    meta: buildPaginationMeta(total, params.page, params.pageSize),
  };
}
