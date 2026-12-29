import type {
  StockMovementDirection,
  StockMovementType,
} from "../../../generated/prisma-client/enums.ts";
import { v } from "../../middleware/validate-request.ts";
import { ValidationError } from "../../shared/errors/app-error.ts";
import { validateInput } from "../../middleware/validate-request.ts";

const movementTypes = [
  "OPENING",
  "INBOUND",
  "OUTBOUND",
  "ADJUSTMENT",
  "TRANSFER_IN",
  "TRANSFER_OUT",
] as const satisfies readonly StockMovementType[];

const movementDirections = ["IN", "OUT"] as const satisfies readonly StockMovementDirection[];

const commonFilters = {
  productId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  warehouseId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  includeZero: v.optional(v.boolean({ coerce: true })),
  page: v.optional(v.string({ minLength: 1, maxLength: 10 })),
  pageSize: v.optional(v.string({ minLength: 1, maxLength: 10 })),
  sortBy: v.optional(v.string({ minLength: 1, maxLength: 32 })),
  sortOrder: v.optional(v.string({ minLength: 1, maxLength: 4 })),
};

export const inventoryBalancesReportSchema = v.object({
  ...commonFilters,
  sortBy: v.optional(v.enum(["updatedAt", "productId", "warehouseId"])),
});

export const inventoryProductsReportSchema = v.object({
  ...commonFilters,
  sortBy: v.optional(v.enum(["productId", "sku", "name"])),
});

export const inventoryWarehousesReportSchema = v.object({
  ...commonFilters,
  sortBy: v.optional(v.enum(["warehouseId", "code", "name"])),
});

export const inventoryMovementsReportSchema = v.object({
  ...commonFilters,
  type: v.optional(v.enum(movementTypes)),
  direction: v.optional(v.enum(movementDirections)),
  start: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  end: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  sortBy: v.optional(v.enum(["occurredAt", "productId", "warehouseId", "quantity"])),
});

export const inventoryMovementSummarySchema = v.object({
  productId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  warehouseId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  type: v.optional(v.enum(movementTypes)),
  direction: v.optional(v.enum(movementDirections)),
  start: v.string({ minLength: 1, maxLength: 64 }),
  end: v.string({ minLength: 1, maxLength: 64 }),
});

export interface UtcDateRange {
  start: Date;
  end: Date;
}

const RFC3339_INSTANT =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/;

export function parseUtcInstant(value: string, field: string): Date {
  const match = RFC3339_INSTANT.exec(value);
  if (!match) {
    throw new ValidationError("Invalid report date range.", [
      {
        field,
        message: `${field} must be an RFC 3339 timestamp with Z or an explicit UTC offset.`,
        code: "INVALID_DATE",
      },
    ]);
  }

  const [, yearText, monthText, dayText, hourText, minuteText, secondText, offset] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  const monthLength = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const offsetParts = offset === "Z" ? [0, 0] : offset.slice(1).split(":").map(Number);

  if (
    month < 1 || month > 12 || day < 1 || day > monthLength ||
    hour > 23 || minute > 59 || second > 59 ||
    offsetParts[0]! > 23 || offsetParts[1]! > 59
  ) {
    throw new ValidationError("Invalid report date range.", [
      { field, message: `${field} is not a valid timestamp.`, code: "INVALID_DATE" },
    ]);
  }

  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) {
    throw new ValidationError("Invalid report date range.", [
      { field, message: `${field} is not a valid timestamp.`, code: "INVALID_DATE" },
    ]);
  }
  return new Date(timestamp);
}

export function parseOptionalUtcRange(
  value: { start?: string; end?: string },
): UtcDateRange | undefined {
  if ((value.start === undefined) !== (value.end === undefined)) {
    throw new ValidationError("Both start and end are required together.", [
      { field: value.start === undefined ? "start" : "end", message: "Provide both start and end.", code: "DATE_RANGE_REQUIRED" },
    ]);
  }
  if (value.start === undefined || value.end === undefined) return undefined;
  return validateUtcRange(value.start, value.end);
}

export function parseRequiredUtcRange(value: { start: string; end: string }): UtcDateRange {
  return validateUtcRange(value.start, value.end);
}

function validateUtcRange(startText: string, endText: string): UtcDateRange {
  const start = parseUtcInstant(startText, "start");
  const end = parseUtcInstant(endText, "end");
  if (start.getTime() >= end.getTime()) {
    throw new ValidationError("Invalid report date range.", [
      { field: "end", message: "end must be later than start; the start is inclusive and the end is exclusive.", code: "INVALID_DATE_RANGE" },
    ]);
  }
  return { start, end };
}

export function parseReportPagination(input: {
  page?: string;
  pageSize?: string;
  sortOrder?: string;
}): { page: number; pageSize: number; skip: number; take: number; sortOrder: "asc" | "desc" } {
  const parsed = validateInput(input, v.object({
    page: v.optional(v.string({ minLength: 1, maxLength: 10 })),
    pageSize: v.optional(v.string({ minLength: 1, maxLength: 10 })),
    sortOrder: v.optional(v.enum(["asc", "desc"])),
  }));
  const page = parsePositiveInteger(parsed.page, 1, "page");
  const pageSize = parsePositiveInteger(parsed.pageSize, 20, "pageSize", 100);
  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    take: pageSize,
    sortOrder: parsed.sortOrder ?? "asc",
  };
}

function parsePositiveInteger(raw: string | undefined, fallback: number, field: string, max?: number): number {
  if (raw === undefined) return fallback;
  if (!/^\d+$/.test(raw)) {
    throw new ValidationError("Invalid report pagination parameters.", [
      { field, message: `${field} must be a positive integer.`, code: "INVALID_PAGINATION" },
    ]);
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1 || (max !== undefined && value > max)) {
    throw new ValidationError("Invalid report pagination parameters.", [
      { field, message: max ? `${field} must be between 1 and ${max}.` : `${field} must be a positive safe integer.`, code: "INVALID_PAGINATION" },
    ]);
  }
  return value;
}
