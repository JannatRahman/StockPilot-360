import { v } from "../../middleware/validate-request.ts";

const DOC_NUMBER_PATTERN = /^[A-Za-z0-9._-]+$/;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

export const listPurchaseOrdersQuerySchema = v.object({
  status: v.optional(
    v.enum([
      "DRAFT",
      "SUBMITTED",
      "APPROVED",
      "SENT_TO_SUPPLIER",
      "ORDERED",
      "PARTIALLY_RECEIVED",
      "RECEIVED",
      "CANCELLED",
    ]),
  ),
  supplierId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  warehouseId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  search: v.optional(v.string({ maxLength: 100 })),
});

export const purchaseOrderTransitionSchema = v.object({
  purchaseOrderId: v.string({ minLength: 1, maxLength: 64 }),
  action: v.enum([
    "SUBMIT_FOR_APPROVAL",
    "APPROVE",
    "REJECT",
    "SEND_TO_SUPPLIER",
    "CANCEL",
  ]),
  reason: v.optional(v.nullable(v.string({ maxLength: 1000 }))),
});

export const purchaseOrderItemInputSchema = v.object({
  productId: v.string({ minLength: 1, maxLength: 64 }),
  orderedQuantity: v.decimal({ positive: true, maxScale: 4 }),
  unitCost: v.decimal({ positive: false, maxScale: 4 }),
});

export const createPurchaseOrderSchema = v.object({
  supplierId: v.string({ minLength: 1, maxLength: 64 }),
  warehouseId: v.optional(v.nullable(v.string({ minLength: 1, maxLength: 64 }))),
  orderNumber: v.string({
    minLength: 1,
    maxLength: 64,
    pattern: DOC_NUMBER_PATTERN,
    patternMessage:
      "Order number may contain only letters, digits, dots, underscores, and hyphens.",
  }),
  expectedAt: v.optional(v.nullable(v.string({ maxLength: 64 }))),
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
  items: v.array(purchaseOrderItemInputSchema, { minLength: 1, maxLength: 100 }),
});

export const updatePurchaseOrderSchema = v.object({
  supplierId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  warehouseId: v.optional(v.nullable(v.string({ minLength: 1, maxLength: 64 }))),
  expectedAt: v.optional(v.nullable(v.string({ maxLength: 64 }))),
  note: v.optional(v.nullable(v.string({ maxLength: 500 }))),
  items: v.optional(
    v.array(purchaseOrderItemInputSchema, { minLength: 1, maxLength: 100 }),
  ),
});

export const listGoodsReceivedNotesQuerySchema = v.object({
  purchaseOrderId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  warehouseId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  search: v.optional(v.string({ maxLength: 100 })),
});

export const receiveGoodsItemInputSchema = v.object({
  purchaseOrderItemId: v.string({ minLength: 1, maxLength: 64 }),
  receivedQuantity: v.decimal({ positive: true, maxScale: 4 }),
});

export const createGoodsReceivedNoteSchema = v.object({
  purchaseOrderId: v.string({ minLength: 1, maxLength: 64 }),
  warehouseId: v.string({ minLength: 1, maxLength: 64 }),
  grnNumber: v.string({
    minLength: 1,
    maxLength: 64,
    pattern: DOC_NUMBER_PATTERN,
    patternMessage:
      "GRN number may contain only letters, digits, dots, underscores, and hyphens.",
  }),
  receivedAt: v.optional(v.nullable(v.string({ maxLength: 64 }))),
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
  items: v.array(receiveGoodsItemInputSchema, { minLength: 1, maxLength: 100 }),
});
