import { z } from "zod";

const decimalStringSchema = z
  .string()
  .trim()
  .regex(/^\d+(?:\.\d{1,6})?$/, "Must be a non-negative decimal string");

const positiveDecimalSchema = z
  .string()
  .trim()
  .regex(/^\d+(?:\.\d{1,6})?$/, "Must be a positive decimal string")
  .refine((v) => Number(v) > 0, "Must be greater than zero");

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format");

const currencyCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO 4217 code");

export const createSupplierSchema = z.object({
  organizationId: z.string().min(1),
  code: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(160),
  email: z.string().trim().email().optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  taxId: z.string().trim().max(80).optional().nullable(),
  paymentTermsDays: z.number().int().min(0).max(365).optional(),
  defaultCurrency: currencyCodeSchema.optional().nullable(),
});

export const updateSupplierSchema = z.object({
  organizationId: z.string().min(1),
  supplierId: z.string().min(1),
  name: z.string().trim().min(1).max(160).optional(),
  email: z.string().trim().email().optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  taxId: z.string().trim().max(80).optional().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE", "BLOCKED"]).optional(),
  paymentTermsDays: z.number().int().min(0).max(365).optional(),
  defaultCurrency: currencyCodeSchema.optional().nullable(),
});

export const receiptAllocationInputSchema = z.object({
  grnItemId: z.string().min(1),
  allocatedQty: positiveDecimalSchema,
  allocatedAmount: decimalStringSchema.optional(),
});

export const invoiceItemInputSchema = z.object({
  productId: z.string().min(1).optional().nullable(),
  poItemId: z.string().min(1).optional().nullable(),
  description: z.string().trim().min(1).max(300),
  quantity: positiveDecimalSchema,
  unitPrice: decimalStringSchema,
  discountType: z.enum(["FIXED", "PERCENTAGE"]).optional().nullable(),
  discountValue: decimalStringSchema.optional().nullable(),
  taxRate: decimalStringSchema.optional(),
  receiptAllocations: z.array(receiptAllocationInputSchema).optional(),
});

export const createSupplierInvoiceSchema = z.object({
  organizationId: z.string().min(1),
  supplierId: z.string().min(1),
  invoiceNumber: z.string().trim().min(1).max(100),
  isNonPo: z.boolean().optional(),
  currencyCode: currencyCodeSchema,
  taxMode: z.enum(["TAX_EXCLUSIVE", "TAX_INCLUSIVE"]).optional(),
  invoiceDiscountType: z.enum(["FIXED", "PERCENTAGE"]).optional().nullable(),
  invoiceDiscountValue: decimalStringSchema.optional().nullable(),
  invoiceDate: isoDateSchema,
  dueDate: isoDateSchema,
  purchaseOrderIds: z.array(z.string().min(1)).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
  items: z.array(invoiceItemInputSchema).min(1),
});

export const updateDraftInvoiceSchema = z.object({
  organizationId: z.string().min(1),
  invoiceNumber: z.string().trim().min(1).max(100).optional(),
  dueDate: isoDateSchema.optional(),
  taxMode: z.enum(["TAX_EXCLUSIVE", "TAX_INCLUSIVE"]).optional(),
  invoiceDiscountType: z.enum(["FIXED", "PERCENTAGE"]).optional().nullable(),
  invoiceDiscountValue: decimalStringSchema.optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  purchaseOrderIds: z.array(z.string().min(1)).optional(),
  items: z.array(invoiceItemInputSchema).min(1).optional(),
});

export const approveInvoiceSchema = z.object({
  organizationId: z.string().min(1),
  decision: z.enum(["APPROVED", "REJECTED"]),
  comment: z.string().trim().max(500).optional(),
});

export const postInvoiceSchema = z.object({
  organizationId: z.string().min(1),
  postingDate: isoDateSchema.optional(),
});

export const createInvoiceAdjustmentSchema = z.object({
  organizationId: z.string().min(1),
  adjustmentNumber: z.string().trim().min(1).max(100),
  type: z.enum(["DEBIT_NOTE", "CREDIT_NOTE"]),
  amount: positiveDecimalSchema,
  reason: z.string().trim().min(1).max(500),
  adjustmentDate: isoDateSchema,
  overCreditPolicy: z
    .enum(["REJECT_OVER_CREDIT", "CAP_AND_CREATE_CREDIT"])
    .optional(),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

// ============================================================================
// PHASE 5F-4 SUPPLIER PAYMENT SCHEMAS
// ============================================================================

export const createSupplierPaymentSchema = z.object({
  organizationId: z.string().min(1),
  supplierId: z.string().min(1),
  paymentNumber: z.string().trim().min(1).max(100),
  currencyCode: currencyCodeSchema,
  amount: positiveDecimalSchema,
  paymentMethod: z.enum([
    "BANK_TRANSFER",
    "CASH",
    "CHEQUE",
    "MOBILE_FINANCIAL_SERVICE",
  ]),
  paymentReference: z.string().trim().min(1).max(150),
  paymentDate: isoDateSchema,
  notes: z.string().trim().max(1000).optional().nullable(),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

export const postSupplierPaymentSchema = z.object({
  organizationId: z.string().min(1),
});

export const paymentAllocationLineSchema = z.object({
  invoiceId: z.string().min(1),
  paymentCurrencyAmount: positiveDecimalSchema,
  invoiceCurrencyAmount: positiveDecimalSchema.optional(),
});

export const allocateSupplierPaymentSchema = z.object({
  organizationId: z.string().min(1),
  allocations: z.array(paymentAllocationLineSchema).min(1),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

export const reverseSupplierPaymentSchema = z.object({
  organizationId: z.string().min(1),
  reason: z.string().trim().min(1).max(500),
  reversalDate: isoDateSchema.optional(),
});

// ============================================================================
// PHASE 5F-5 ACCOUNTS PAYABLE SCHEMAS
// ============================================================================

export const apBaseQuerySchema = z.object({
  organizationId: z.string().min(1),
  supplierId: z.string().min(1).optional(),
  currencyCode: currencyCodeSchema.optional(),
  asOfDate: isoDateSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const apInvoicesQuerySchema = apBaseQuerySchema.extend({
  paymentStatus: z.enum(["UNPAID", "PARTIALLY_PAID", "PAID"]).optional(),
  overdueOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  openOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

// ============================================================================
// PHASE 5F-6 INVENTORY COSTING, FIFO & COGS SCHEMAS
// ============================================================================

export const openingInventoryCostSchema = z.object({
  organizationId: z.string().min(1),
  warehouseId: z.string().min(1),
  productId: z.string().min(1),
  quantity: positiveDecimalSchema,
  unitCost: decimalStringSchema,
  currencyCode: currencyCodeSchema,
  businessDate: isoDateSchema,
  reference: z.string().trim().min(1).max(120).optional(),
  note: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

export const postGrnCostLayerSchema = z.object({
  organizationId: z.string().min(1),
  postingDate: isoDateSchema.optional(),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

export const createStockTransferSchema = z.object({
  organizationId: z.string().min(1),
  transferNumber: z.string().trim().min(1).max(100),
  sourceWarehouseId: z.string().min(1),
  destWarehouseId: z.string().min(1),
  transferDate: isoDateSchema,
  executeImmediately: z.boolean().optional(),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: positiveDecimalSchema,
      }),
    )
    .min(1),
});

export const executeStockTransferSchema = z.object({
  organizationId: z.string().min(1),
  transferDate: isoDateSchema.optional(),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

export const createLandedCostDocumentSchema = z.object({
  organizationId: z.string().min(1),
  documentNumber: z.string().trim().min(1).max(100),
  costType: z.enum([
    "FREIGHT",
    "CUSTOMS_DUTY",
    "INSURANCE",
    "HANDLING",
    "OTHER",
  ]),
  allocationMethod: z
    .enum(["QUANTITY", "VALUE", "WEIGHT", "VOLUME"])
    .optional(),
  currencyCode: currencyCodeSchema,
  totalAmount: positiveDecimalSchema,
  documentDate: isoDateSchema,
  reference: z.string().trim().max(150).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

export const allocateLandedCostSchema = z.object({
  organizationId: z.string().min(1),
  targetLayerIds: z.array(z.string().min(1)).min(1),
  allocationMethod: z
    .enum(["QUANTITY", "VALUE", "WEIGHT", "VOLUME"])
    .optional(),
  businessDate: isoDateSchema.optional(),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

const signedDecimalSchema = z
  .string()
  .trim()
  .regex(/^-?\d+(?:\.\d{1,6})?$/, "Must be a valid decimal string");

export const createStockAdjustmentSchema = z.object({
  organizationId: z.string().min(1),
  adjustmentNumber: z.string().trim().min(1).max(100),
  warehouseId: z.string().min(1),
  productId: z.string().min(1),
  type: z.enum(["INCREASE", "DECREASE", "WRITE_OFF", "REVALUATION"]),
  quantityDelta: signedDecimalSchema,
  unitCost: decimalStringSchema.optional().nullable(),
  currencyCode: currencyCodeSchema.optional().nullable(),
  reason: z.string().trim().min(1).max(500),
  adjustmentDate: isoDateSchema,
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

export const reverseStockAdjustmentSchema = z.object({
  organizationId: z.string().min(1),
  reversalDate: isoDateSchema.optional(),
  reason: z.string().trim().min(1).max(500),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

export const dispatchFulfillmentCogsSchema = z.object({
  organizationId: z.string().min(1),
  salesOrderId: z.string().min(1),
  fulfillmentNo: z.string().trim().min(1).max(100),
  dispatchDate: isoDateSchema,
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
  items: z
    .array(
      z.object({
        salesOrderItemId: z.string().min(1),
        quantity: positiveDecimalSchema,
      }),
    )
    .min(1),
});

export const costLayersQuerySchema = z.object({
  organizationId: z.string().min(1),
  warehouseId: z.string().min(1).optional(),
  productId: z.string().min(1).optional(),
  currencyCode: currencyCodeSchema.optional(),
  openOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const costEventsQuerySchema = z.object({
  organizationId: z.string().min(1),
  warehouseId: z.string().min(1).optional(),
  productId: z.string().min(1).optional(),
  eventType: z
    .enum([
      "OPENING_COST",
      "RECEIPT_COST",
      "CONSUMPTION",
      "TRANSFER_OUT",
      "TRANSFER_IN",
      "LANDED_COST_ALLOCATION",
      "PRICE_VARIANCE",
      "STOCK_ADJUSTMENT",
      "REVERSAL",
    ])
    .optional(),
  fromDate: isoDateSchema.optional(),
  toDate: isoDateSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

// ============================================================================
// PHASE 5F-7 FINANCIAL REPORTS & ANALYTICS SCHEMAS
// ============================================================================

export const financialReportQuerySchema = z.object({
  organizationId: z.string().min(1),
  supplierId: z.string().min(1).optional(),
  warehouseId: z.string().min(1).optional(),
  productId: z.string().min(1).optional(),
  currencyCode: currencyCodeSchema.optional(),
  status: z.string().trim().min(1).max(40).optional(),
  costType: z
    .enum(["FREIGHT", "CUSTOMS_DUTY", "INSURANCE", "HANDLING", "OTHER"])
    .optional(),
  allocationMethod: z
    .enum(["QUANTITY", "VALUE", "WEIGHT", "VOLUME"])
    .optional(),
  eventType: z
    .enum([
      "OPENING_COST",
      "RECEIPT_COST",
      "CONSUMPTION",
      "TRANSFER_OUT",
      "TRANSFER_IN",
      "LANDED_COST_ALLOCATION",
      "PRICE_VARIANCE",
      "STOCK_ADJUSTMENT",
      "REVERSAL",
    ])
    .optional(),
  fromDate: isoDateSchema.optional(),
  toDate: isoDateSchema.optional(),
  asOfDate: isoDateSchema.optional(),
  sortBy: z.string().trim().min(1).max(40).optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
