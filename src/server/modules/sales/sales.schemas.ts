import { v } from "../../middleware/validate-request.ts";

const ORDER_NUMBER_PATTERN = /^[A-Za-z0-9._-]+$/;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

export const salesOrderItemInputSchema = v.object({
  productId: v.string({ minLength: 1, maxLength: 64 }),
  quantity: v.decimal({ positive: true, maxScale: 4 }),
  unitPrice: v.decimal({ positive: false, maxScale: 4 }),
});

export const createSalesOrderSchema = v.object({
  customerId: v.string({ minLength: 1, maxLength: 64 }),
  warehouseId: v.string({ minLength: 1, maxLength: 64 }),
  orderNumber: v.string({
    minLength: 1,
    maxLength: 64,
    pattern: ORDER_NUMBER_PATTERN,
    patternMessage: "Order number may contain only letters, digits, dots, underscores, and hyphens.",
  }),
  note: v.optional(v.nullable(v.string({ maxLength: 500 }))),
  idempotencyKey: v.optional(
    v.string({
      minLength: 1,
      maxLength: 128,
      pattern: IDEMPOTENCY_KEY_PATTERN,
      patternMessage: "Idempotency-Key must contain only letters, numbers, '.', '_', ':', or '-'.",
    }),
  ),
  items: v.array(salesOrderItemInputSchema, { minLength: 1, maxLength: 100 }),
});

export const updateSalesOrderSchema = v.object({
  customerId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  warehouseId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  note: v.optional(v.nullable(v.string({ maxLength: 500 }))),
  items: v.optional(v.array(salesOrderItemInputSchema, { minLength: 1, maxLength: 100 })),
});

export const listSalesOrdersQuerySchema = v.object({
  status: v.optional(v.enum(["DRAFT", "CONFIRMED", "FULFILLED", "CANCELLED"])),
  customerId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  warehouseId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  search: v.optional(v.string({ maxLength: 100 })),
});
