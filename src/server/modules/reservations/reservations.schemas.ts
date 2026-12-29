import { v } from "../../middleware/validate-request.ts";
import { IDEMPOTENCY_KEY_HEADER } from "../inventory/inventory.schemas.ts";

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

export { IDEMPOTENCY_KEY_HEADER };

export const listReservationsQuerySchema = v.object({
  status: v.optional(v.enum(["ACTIVE", "RELEASED", "CONSUMED"])),
  productId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  warehouseId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
});

export const createReservationSchema = v.object({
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

export const reservationActionSchema = v.object({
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
