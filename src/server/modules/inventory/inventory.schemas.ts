import { v } from "../../middleware/validate-request.ts";
import { ValidationError } from "../../shared/errors/app-error.ts";

export const IDEMPOTENCY_KEY_HEADER = "idempotency-key";
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

export function normalizeIdempotencyKey(raw?: string | null): string | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }

  const trimmed = raw.trim();
  if (!trimmed || !IDEMPOTENCY_KEY_PATTERN.test(trimmed)) {
    throw new ValidationError("Invalid Idempotency-Key.", [
      {
        field: "idempotencyKey",
        message:
          "Idempotency-Key must be 1 to 128 characters using letters, numbers, '.', '_', ':', or '-'.",
        code: "INVALID_IDEMPOTENCY_KEY",
      },
    ]);
  }

  return trimmed;
}

export function resolveRequestIdempotencyKey(
  request: Request,
  bodyKey?: string | null,
): string | undefined {
  const headerRaw = request.headers.get(IDEMPOTENCY_KEY_HEADER);
  const normalizedHeader =
    headerRaw !== null ? normalizeIdempotencyKey(headerRaw) : undefined;
  const normalizedBody = normalizeIdempotencyKey(bodyKey);

  if (
    normalizedHeader &&
    normalizedBody &&
    normalizedHeader !== normalizedBody
  ) {
    throw new ValidationError(
      "Idempotency-Key header does not match idempotencyKey in request body.",
      [
        {
          field: "idempotencyKey",
          message:
            "Idempotency-Key header and body idempotencyKey must match when both are provided.",
          code: "IDEMPOTENCY_KEY_MISMATCH",
        },
      ],
    );
  }

  return normalizedHeader ?? normalizedBody;
}

export const listInventoryQuerySchema = v.object({
  productId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  warehouseId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  search: v.optional(v.string({ maxLength: 100 })),
  inStockOnly: v.optional(v.boolean({ coerce: true })),
});

export const listStockMovementsQuerySchema = v.object({
  productId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  warehouseId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  type: v.optional(
    v.enum([
      "OPENING",
      "INBOUND",
      "OUTBOUND",
      "ADJUSTMENT",
      "TRANSFER_IN",
      "TRANSFER_OUT",
    ]),
  ),
  direction: v.optional(v.enum(["IN", "OUT"])),
  transferGroupId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
});

export const listStockAdjustmentsQuerySchema = v.object({
  productId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  warehouseId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  direction: v.optional(v.enum(["IN", "OUT"])),
});

export const listTransfersQuerySchema = v.object({
  productId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  warehouseId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  transferGroupId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
});

export const createStockMovementSchema = v.object({
  productId: v.string({ minLength: 1, maxLength: 64 }),
  warehouseId: v.string({ minLength: 1, maxLength: 64 }),
  type: v.enum(["OPENING", "INBOUND", "OUTBOUND"]),
  quantity: v.decimal({ positive: true, maxScale: 4 }),
  reference: v.optional(v.nullable(v.string({ maxLength: 120 }))),
  note: v.optional(v.nullable(v.string({ maxLength: 500 }))),
  idempotencyKey: v.optional(
    v.string({
      minLength: 1,
      maxLength: 128,
      pattern: IDEMPOTENCY_KEY_PATTERN,
      patternMessage:
        "Idempotency-Key must contain only letters, numbers, '.', '_', ':', or '-'.",
    }),
  ),
});

export const stockInSchema = v.object({
  productId: v.string({ minLength: 1, maxLength: 64 }),
  warehouseId: v.string({ minLength: 1, maxLength: 64 }),
  quantity: v.decimal({ positive: true, maxScale: 4 }),
  type: v.optional(v.enum(["OPENING", "INBOUND"])),
  reference: v.optional(v.nullable(v.string({ maxLength: 120 }))),
  note: v.optional(v.nullable(v.string({ maxLength: 500 }))),
  idempotencyKey: v.optional(
    v.string({
      minLength: 1,
      maxLength: 128,
      pattern: IDEMPOTENCY_KEY_PATTERN,
      patternMessage:
        "Idempotency-Key must contain only letters, numbers, '.', '_', ':', or '-'.",
    }),
  ),
});

export const stockOutSchema = v.object({
  productId: v.string({ minLength: 1, maxLength: 64 }),
  warehouseId: v.string({ minLength: 1, maxLength: 64 }),
  quantity: v.decimal({ positive: true, maxScale: 4 }),
  reference: v.optional(v.nullable(v.string({ maxLength: 120 }))),
  note: v.optional(v.nullable(v.string({ maxLength: 500 }))),
  idempotencyKey: v.optional(
    v.string({
      minLength: 1,
      maxLength: 128,
      pattern: IDEMPOTENCY_KEY_PATTERN,
      patternMessage:
        "Idempotency-Key must contain only letters, numbers, '.', '_', ':', or '-'.",
    }),
  ),
});

export const stockAdjustmentSchema = v.object({
  productId: v.string({ minLength: 1, maxLength: 64 }),
  warehouseId: v.string({ minLength: 1, maxLength: 64 }),
  direction: v.enum(["IN", "OUT"]),
  quantity: v.decimal({ positive: true, maxScale: 4 }),
  reference: v.optional(v.nullable(v.string({ maxLength: 120 }))),
  note: v.string({ minLength: 1, maxLength: 500 }),
  idempotencyKey: v.optional(
    v.string({
      minLength: 1,
      maxLength: 128,
      pattern: IDEMPOTENCY_KEY_PATTERN,
      patternMessage:
        "Idempotency-Key must contain only letters, numbers, '.', '_', ':', or '-'.",
    }),
  ),
});

export const transferStockSchema = v.object({
  sourceWarehouseId: v.string({ minLength: 1, maxLength: 64 }),
  destinationWarehouseId: v.string({ minLength: 1, maxLength: 64 }),
  productId: v.string({ minLength: 1, maxLength: 64 }),
  quantity: v.decimal({ positive: true, maxScale: 4 }),
  reference: v.optional(v.nullable(v.string({ maxLength: 120 }))),
  note: v.optional(v.nullable(v.string({ maxLength: 500 }))),
  idempotencyKey: v.optional(
    v.string({
      minLength: 1,
      maxLength: 128,
      pattern: IDEMPOTENCY_KEY_PATTERN,
      patternMessage:
        "Idempotency-Key must contain only letters, numbers, '.', '_', ':', or '-'.",
    }),
  ),
});

export const reservationSchema = v.object({
  productId: v.string({ minLength: 1, maxLength: 64 }),
  warehouseId: v.string({ minLength: 1, maxLength: 64 }),
  quantity: v.decimal({ positive: true, maxScale: 4 }),
  reference: v.optional(v.nullable(v.string({ maxLength: 120 }))),
  note: v.optional(v.nullable(v.string({ maxLength: 500 }))),
});
