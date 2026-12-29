import type { PurchaseOrderStatus } from "../../../generated/prisma/enums.ts";
import { Decimal } from "../../../generated/prisma/internal/prismaNamespace.ts";
import { PERMISSIONS } from "../../../lib/permissions.ts";
import type { PaginatedResult, PaginationParams } from "../../../types/api.ts";
import type { TenantContext } from "../../../types/auth.ts";
import type {
  GoodsReceivedNoteDto,
  GoodsReceivedNoteItemDto,
  PurchaseOrderDto,
  PurchaseOrderItemDto,
  PurchaseOrderMutationResult,
  ReceiveGoodsResult,
} from "../../../types/procurement.ts";
import { assertPermission } from "../../middleware/authorize.ts";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../shared/errors/app-error.ts";
import { createPaginatedResult } from "../../shared/utils/pagination.ts";
import { recordAuditLog } from "../audit/audit.service.ts";
import {
  formatDecimal,
  parsePositiveQuantity,
  toDecimal,
  type DecimalInput,
} from "../inventory/inventory.decimal.ts";
import { normalizeIdempotencyKey } from "../inventory/inventory.schemas.ts";
import {
  formatBalanceDto,
  formatMovementDto,
} from "../inventory/inventory.service.ts";
import {
  createPrismaProcurementRunner,
  isProcurementIdempotencyViolation,
  type ProcurementRunner,
  type ProcurementTx,
  type StoredGrnItemRow,
  type StoredGrnRow,
  type StoredPurchaseOrderItemRow,
  type StoredPurchaseOrderRow,
} from "./procurement.persistence.ts";

export interface PurchaseOrderItemInput {
  productId: string;
  orderedQuantity: DecimalInput;
  unitCost: DecimalInput;
}

export interface CreatePurchaseOrderInput {
  supplierId: string;
  warehouseId?: string | null;
  orderNumber: string;
  expectedAt?: string | null;
  note?: string | null;
  idempotencyKey?: string | null;
  items: PurchaseOrderItemInput[];
}

export interface UpdatePurchaseOrderInput {
  supplierId?: string;
  warehouseId?: string | null;
  expectedAt?: string | null;
  note?: string | null;
  items?: PurchaseOrderItemInput[];
}

export interface PurchaseOrderListQuery extends PaginationParams {
  status?: PurchaseOrderStatus;
  supplierId?: string;
  warehouseId?: string;
  search?: string;
}

export interface ReceiveGoodsItemInput {
  purchaseOrderItemId: string;
  receivedQuantity: DecimalInput;
}

export interface CreateGoodsReceivedNoteInput {
  purchaseOrderId: string;
  warehouseId: string;
  grnNumber: string;
  receivedAt?: string | null;
  note?: string | null;
  idempotencyKey?: string | null;
  items: ReceiveGoodsItemInput[];
}

export type PurchaseOrderTransitionAction =
  | "SUBMIT_FOR_APPROVAL"
  | "APPROVE"
  | "REJECT"
  | "SEND_TO_SUPPLIER"
  | "CANCEL";

export interface PurchaseOrderTransitionInput {
  action: PurchaseOrderTransitionAction;
  reason?: string | null;
}

export interface GoodsReceivedNoteListQuery extends PaginationParams {
  purchaseOrderId?: string;
  warehouseId?: string;
  search?: string;
}

export interface PurchaseOrderReadRow extends StoredPurchaseOrderRow {
  supplier?: { id: string; code: string; name: string };
  warehouse?: { id: string; code: string; name: string } | null;
  items: Array<
    StoredPurchaseOrderItemRow & {
      product?: { id: string; sku: string; name: string };
    }
  >;
}

export interface GoodsReceivedNoteReadRow extends StoredGrnRow {
  purchaseOrder?: {
    id: string;
    orderNumber: string;
    status: PurchaseOrderStatus;
  };
  warehouse?: { id: string; code: string; name: string };
  items: Array<
    StoredGrnItemRow & {
      product?: { id: string; sku: string; name: string };
    }
  >;
}

export interface PurchaseOrderReadRepository {
  findMany(args: {
    where: Record<string, unknown>;
    orderBy: [{ createdAt: "desc" }, { id: "desc" }];
    skip: number;
    take: number;
    include: Record<string, unknown>;
  }): Promise<PurchaseOrderReadRow[]>;
  count(args: { where: Record<string, unknown> }): Promise<number>;
  findFirst(args: {
    where: { id: string; organizationId: string };
    include: Record<string, unknown>;
  }): Promise<PurchaseOrderReadRow | null>;
}

export interface GoodsReceivedNoteReadRepository {
  findMany(args: {
    where: Record<string, unknown>;
    orderBy: [{ receivedAt: "desc" }, { id: "desc" }];
    skip: number;
    take: number;
    include: Record<string, unknown>;
  }): Promise<GoodsReceivedNoteReadRow[]>;
  count(args: { where: Record<string, unknown> }): Promise<number>;
  findFirst(args: {
    where: { id: string; organizationId: string };
    include: Record<string, unknown>;
  }): Promise<GoodsReceivedNoteReadRow | null>;
}

function parseNonNegativeCost(input: DecimalInput, field = "unitCost"): Decimal {
  const raw =
    input instanceof Decimal
      ? input.toString()
      : typeof input === "string"
        ? input.trim()
        : String(input);
  if (!/^\d{1,14}(?:\.\d{1,4})?$/.test(raw)) {
    throw new ValidationError("Invalid unit cost.", [
      {
        field,
        message: "unitCost must be a non-negative decimal with up to 4 decimal places.",
        code: "INVALID_DECIMAL_FORMAT",
      },
    ]);
  }
  const dec = new Decimal(raw);
  if (!dec.isFinite() || dec.lt(0)) {
    throw new ValidationError("Invalid unit cost.", [
      { field, message: "unitCost cannot be negative.", code: "INVALID_COST" },
    ]);
  }
  return dec;
}

function normalizeOptionalText(value?: string | null): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseOptionalDate(value?: string | null, field = "date"): Date | null {
  const trimmed = normalizeOptionalText(value);
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) {
    throw new ValidationError(`Invalid ${field}.`, [
      { field, message: `${field} must be a valid ISO-8601 date.`, code: "INVALID_DATE" },
    ]);
  }
  return date;
}

function requireIdentifier(value: string, field: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) {
    throw new ValidationError(`Invalid ${label}.`, [
      {
        field,
        message: `${label} is required and must be at most 64 characters.`,
        code: "INVALID_IDENTIFIER",
      },
    ]);
  }
  return trimmed;
}

export function formatPoItemDto(
  row: StoredPurchaseOrderItemRow & {
    product?: { id: string; sku: string; name: string };
  },
): PurchaseOrderItemDto {
  return {
    id: row.id,
    organizationId: row.organizationId,
    purchaseOrderId: row.purchaseOrderId,
    productId: row.productId,
    orderedQuantity: formatDecimal(row.orderedQuantity),
    receivedQuantity: formatDecimal(row.receivedQuantity),
    unitCost: formatDecimal(row.unitCost),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    ...(row.product ? { product: row.product } : {}),
  };
}

export function formatPoDto(row: PurchaseOrderReadRow): PurchaseOrderDto {
  return {
    id: row.id,
    organizationId: row.organizationId,
    supplierId: row.supplierId,
    warehouseId: row.warehouseId,
    orderNumber: row.orderNumber,
    status: row.status,
    expectedAt: row.expectedAt,
    orderedAt: row.orderedAt,
    cancelledAt: row.cancelledAt,
    note: row.note,
    createdByUserId: row.createdByUserId,
    idempotencyKey: row.idempotencyKey,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    ...(row.supplier ? { supplier: row.supplier } : {}),
    ...(row.warehouse !== undefined ? { warehouse: row.warehouse } : {}),
    items: row.items.map(formatPoItemDto),
  };
}

export function formatGrnItemDto(
  row: StoredGrnItemRow & {
    product?: { id: string; sku: string; name: string };
  },
): GoodsReceivedNoteItemDto {
  return {
    id: row.id,
    organizationId: row.organizationId,
    goodsReceivedNoteId: row.goodsReceivedNoteId,
    purchaseOrderItemId: row.purchaseOrderItemId,
    productId: row.productId,
    receivedQuantity: formatDecimal(row.receivedQuantity),
    stockMovementId: row.stockMovementId,
    createdAt: row.createdAt,
    ...(row.product ? { product: row.product } : {}),
  };
}

export function formatGrnDto(row: GoodsReceivedNoteReadRow): GoodsReceivedNoteDto {
  return {
    id: row.id,
    organizationId: row.organizationId,
    purchaseOrderId: row.purchaseOrderId,
    warehouseId: row.warehouseId,
    grnNumber: row.grnNumber,
    receivedAt: row.receivedAt,
    receivedByUserId: row.receivedByUserId,
    note: row.note,
    idempotencyKey: row.idempotencyKey,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    ...(row.purchaseOrder ? { purchaseOrder: row.purchaseOrder } : {}),
    ...(row.warehouse ? { warehouse: row.warehouse } : {}),
    items: row.items.map(formatGrnItemDto),
  };
}

async function validateAndNormalizePoItems(
  tx: ProcurementTx,
  organizationId: string,
  items: PurchaseOrderItemInput[],
) {
  if (!items || items.length === 0) {
    throw new ValidationError("Purchase order must contain at least one item.", [
      { field: "items", message: "At least one item is required.", code: "EMPTY_ITEMS" },
    ]);
  }

  const seenProducts = new Set<string>();
  const normalized: Array<{
    productId: string;
    orderedQuantity: Decimal;
    unitCost: Decimal;
  }> = [];

  for (let i = 0; i < items.length; i += 1) {
    const raw = items[i];
    const productId = requireIdentifier(raw.productId, `items.${i}.productId`, "productId");
    if (seenProducts.has(productId)) {
      throw new ValidationError("Duplicate product in purchase order items.", [
        {
          field: `items.${i}.productId`,
          message: "Each product may appear only once per purchase order.",
          code: "DUPLICATE_ITEM",
        },
      ]);
    }
    seenProducts.add(productId);

    const orderedQuantity = parsePositiveQuantity(
      raw.orderedQuantity,
      `items.${i}.orderedQuantity`,
    );
    const unitCost = parseNonNegativeCost(raw.unitCost, `items.${i}.unitCost`);

    const product = await tx.findProduct(organizationId, productId);
    if (!product) {
      throw new NotFoundError("Product not found in this organization.");
    }
    if (product.status !== "ACTIVE") {
      throw new ConflictError("Only active products can be added to a purchase order.");
    }

    normalized.push({ productId, orderedQuantity, unitCost });
  }

  return normalized;
}

function buildPoReplayOrConflict(
  existing: StoredPurchaseOrderRow,
  expected: {
    supplierId: string;
    warehouseId: string | null;
    orderNumber: string;
    expectedAt: Date | null;
    note: string | null;
    items: Array<{ productId: string; orderedQuantity: Decimal; unitCost: Decimal }>;
  },
): PurchaseOrderMutationResult {
  const sameHeader =
    existing.supplierId === expected.supplierId &&
    existing.warehouseId === expected.warehouseId &&
    existing.orderNumber === expected.orderNumber &&
    (existing.expectedAt?.getTime() ?? null) === (expected.expectedAt?.getTime() ?? null) &&
    existing.note === expected.note &&
    existing.items.length === expected.items.length;

  let sameItems = sameHeader;
  if (sameHeader) {
    const existingByProduct = new Map(
      existing.items.map((item) => [item.productId, item]),
    );
    for (const exp of expected.items) {
      const match = existingByProduct.get(exp.productId);
      if (
        !match ||
        !toDecimal(match.orderedQuantity).eq(exp.orderedQuantity) ||
        !toDecimal(match.unitCost).eq(exp.unitCost)
      ) {
        sameItems = false;
        break;
      }
    }
  }

  if (!sameItems) {
    throw new ConflictError(
      "Idempotency-Key was already used with different purchase order parameters.",
    );
  }

  return {
    replayed: true,
    purchaseOrder: formatPoDto(existing),
  };
}

export async function createPurchaseOrderWithRunner(
  runner: ProcurementRunner,
  organizationId: string,
  actorUserId: string,
  input: CreatePurchaseOrderInput,
): Promise<PurchaseOrderMutationResult> {
  const supplierId = requireIdentifier(input.supplierId, "supplierId", "supplierId");
  const warehouseId = input.warehouseId
    ? requireIdentifier(input.warehouseId, "warehouseId", "warehouseId")
    : null;
  const orderNumber = input.orderNumber.trim();
  const expectedAt = parseOptionalDate(input.expectedAt, "expectedAt");
  const note = normalizeOptionalText(input.note);
  const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);

  try {
    return await runner.runTransaction(async (tx) => {
      const items = await validateAndNormalizePoItems(
        tx,
        organizationId,
        input.items,
      );

      if (idempotencyKey) {
        const existing = await tx.findPurchaseOrderByIdempotencyKey(
          organizationId,
          idempotencyKey,
        );
        if (existing) {
          return buildPoReplayOrConflict(existing, {
            supplierId,
            warehouseId,
            orderNumber,
            expectedAt,
            note,
            items,
          });
        }
      }

      const duplicateNum = await tx.findPurchaseOrderByNumber(
        organizationId,
        orderNumber,
      );
      if (duplicateNum) {
        throw new ConflictError("A purchase order with this orderNumber already exists.");
      }

      const supplier = await tx.findSupplier(organizationId, supplierId);
      if (!supplier) {
        throw new NotFoundError("Supplier not found in this organization.");
      }
      if (!supplier.isActive) {
        throw new ConflictError("Supplier must be active to create a purchase order.");
      }

      if (warehouseId) {
        const warehouse = await tx.findWarehouse(organizationId, warehouseId);
        if (!warehouse) {
          throw new NotFoundError("Warehouse not found in this organization.");
        }
        if (!warehouse.isActive) {
          throw new ConflictError("Warehouse must be active.");
        }
      }

      const created = await tx.createPurchaseOrder({
        organizationId,
        supplierId,
        warehouseId,
        orderNumber,
        expectedAt,
        note,
        createdByUserId: actorUserId,
        idempotencyKey: idempotencyKey ?? null,
        items,
      });

      await recordAuditLog(tx, {
        organizationId,
        actorUserId,
        action: "procurement.purchase_order.created",
        entityType: "PurchaseOrder",
        entityId: created.id,
        metadata: {
          orderNumber: created.orderNumber,
          supplierId: created.supplierId,
          itemCount: created.items.length,
          idempotencyKey: idempotencyKey ?? null,
        },
      });

      return {
        replayed: false,
        purchaseOrder: formatPoDto(created),
      };
    });
  } catch (error) {
    if (idempotencyKey && isProcurementIdempotencyViolation(error)) {
      const existing = await runner.findPurchaseOrderByIdempotencyKey(
        organizationId,
        idempotencyKey,
      );
      if (existing) {
        const normalizedItems = input.items.map((i) => ({
          productId: i.productId.trim(),
          orderedQuantity: parsePositiveQuantity(i.orderedQuantity),
          unitCost: parseNonNegativeCost(i.unitCost),
        }));
        return buildPoReplayOrConflict(existing, {
          supplierId,
          warehouseId,
          orderNumber,
          expectedAt,
          note,
          items: normalizedItems,
        });
      }
    }
    throw error;
  }
}

export async function updatePurchaseOrderWithRunner(
  runner: ProcurementRunner,
  organizationId: string,
  actorUserId: string,
  purchaseOrderIdInput: string,
  input: UpdatePurchaseOrderInput,
): Promise<PurchaseOrderDto> {
  const purchaseOrderId = requireIdentifier(
    purchaseOrderIdInput,
    "purchaseOrderId",
    "purchaseOrderId",
  );

  return runner.runTransaction(async (tx) => {
    const locked = await tx.lockPurchaseOrderById(organizationId, purchaseOrderId);
    if (!locked) {
      throw new NotFoundError("Purchase order not found in this organization.");
    }
    if (locked.status !== "DRAFT") {
      throw new ConflictError(
        `Only DRAFT purchase orders can be updated (current status: ${locked.status}).`,
      );
    }

    const updateData: {
      supplierId?: string;
      warehouseId?: string | null;
      expectedAt?: Date | null;
      note?: string | null;
    } = {};

    if (input.supplierId !== undefined) {
      const supplierId = requireIdentifier(
        input.supplierId,
        "supplierId",
        "supplierId",
      );
      const supplier = await tx.findSupplier(organizationId, supplierId);
      if (!supplier) {
        throw new NotFoundError("Supplier not found in this organization.");
      }
      if (!supplier.isActive) {
        throw new ConflictError("Supplier must be active.");
      }
      updateData.supplierId = supplierId;
    }

    if (input.warehouseId !== undefined) {
      if (input.warehouseId === null) {
        updateData.warehouseId = null;
      } else {
        const warehouseId = requireIdentifier(
          input.warehouseId,
          "warehouseId",
          "warehouseId",
        );
        const warehouse = await tx.findWarehouse(organizationId, warehouseId);
        if (!warehouse) {
          throw new NotFoundError("Warehouse not found in this organization.");
        }
        if (!warehouse.isActive) {
          throw new ConflictError("Warehouse must be active.");
        }
        updateData.warehouseId = warehouseId;
      }
    }

    if (input.expectedAt !== undefined) {
      updateData.expectedAt = parseOptionalDate(input.expectedAt, "expectedAt");
    }

    if (input.note !== undefined) {
      updateData.note = normalizeOptionalText(input.note);
    }

    const replaceItems =
      input.items !== undefined
        ? await validateAndNormalizePoItems(tx, organizationId, input.items)
        : undefined;

    if (Object.keys(updateData).length === 0 && replaceItems === undefined) {
      throw new BadRequestError("At least one field must be provided to update.");
    }

    const updated = await tx.updatePurchaseOrder(
      organizationId,
      purchaseOrderId,
      updateData,
      replaceItems,
    );

    await recordAuditLog(tx, {
      organizationId,
      actorUserId,
      action: "procurement.purchase_order.updated",
      entityType: "PurchaseOrder",
      entityId: purchaseOrderId,
      metadata: {
        changedFields: [
          ...Object.keys(updateData),
          ...(replaceItems !== undefined ? ["items"] : []),
        ],
      },
    });

    return formatPoDto(updated);
  });
}

export async function submitPurchaseOrderWithRunner(
  runner: ProcurementRunner,
  organizationId: string,
  actorUserId: string,
  purchaseOrderIdInput: string,
): Promise<PurchaseOrderDto> {
  const purchaseOrderId = requireIdentifier(
    purchaseOrderIdInput,
    "purchaseOrderId",
    "purchaseOrderId",
  );
  return runner.runTransaction(async (tx) => {
    const locked = await tx.lockPurchaseOrderById(organizationId, purchaseOrderId);
    if (!locked) throw new NotFoundError("Purchase order not found in this organization.");
    if (locked.status !== "DRAFT") {
      throw new ConflictError(`Cannot submit purchase order with status ${locked.status}.`);
    }
    if (locked.items.length === 0) {
      throw new ConflictError("Purchase order must have at least one item before submitting.");
    }
    const supplier = await tx.findSupplier(organizationId, locked.supplierId);
    if (!supplier || !supplier.isActive) {
      throw new ConflictError("Supplier must be active before submitting purchase order.");
    }
    const updated = await tx.updatePurchaseOrder(organizationId, purchaseOrderId, {
      status: "ORDERED",
      orderedAt: new Date(),
    });
    await recordAuditLog(tx, {
      organizationId,
      actorUserId,
      action: "procurement.purchase_order.submitted",
      entityType: "PurchaseOrder",
      entityId: purchaseOrderId,
      metadata: { orderNumber: updated.orderNumber },
    });
    return formatPoDto(updated);
  });
}

export async function transitionPurchaseOrderWithRunner(
  runner: ProcurementRunner,
  organizationId: string,
  actorUserId: string,
  purchaseOrderIdInput: string,
  input: PurchaseOrderTransitionInput,
): Promise<PurchaseOrderDto> {
  const purchaseOrderId = requireIdentifier(
    purchaseOrderIdInput,
    "purchaseOrderId",
    "purchaseOrderId",
  );
  const reason = normalizeOptionalText(input.reason);
  if (input.action === "REJECT" && !reason) {
    throw new ValidationError("A reason is required when rejecting a purchase order.", [
      { field: "reason", message: "A rejection reason is required.", code: "REJECTION_REASON_REQUIRED" },
    ]);
  }

  return runner.runTransaction(async (tx) => {
    const locked = await tx.lockPurchaseOrderById(organizationId, purchaseOrderId);
    if (!locked) throw new NotFoundError("Purchase order not found in this organization.");

    let nextStatus: PurchaseOrderStatus;
    let auditAction: string;
    let cancelledAt: Date | null | undefined;
    switch (input.action) {
      case "SUBMIT_FOR_APPROVAL":
        if (locked.status !== "DRAFT") throw new ConflictError(`Cannot submit purchase order with status ${locked.status}.`);
        if (locked.items.length === 0) throw new ConflictError("Purchase order must have at least one item before submitting.");
        {
          const supplier = await tx.findSupplier(organizationId, locked.supplierId);
          if (!supplier || !supplier.isActive) throw new ConflictError("Supplier must be active before submitting purchase order.");
        }
        nextStatus = "SUBMITTED";
        auditAction = "procurement.purchase_order.submitted_for_approval";
        break;
      case "APPROVE":
        if (locked.status !== "SUBMITTED") throw new ConflictError(`Cannot approve purchase order with status ${locked.status}.`);
        nextStatus = "APPROVED";
        auditAction = "procurement.purchase_order.approved";
        break;
      case "REJECT":
        if (locked.status !== "SUBMITTED") throw new ConflictError(`Cannot reject purchase order with status ${locked.status}.`);
        nextStatus = "DRAFT";
        auditAction = "procurement.purchase_order.rejected";
        break;
      case "SEND_TO_SUPPLIER":
        if (locked.status !== "APPROVED") throw new ConflictError(`Cannot send purchase order with status ${locked.status}.`);
        nextStatus = "SENT_TO_SUPPLIER";
        auditAction = "procurement.purchase_order.sent_to_supplier";
        break;
      case "CANCEL":
        if (locked.status !== "DRAFT" && locked.status !== "SUBMITTED") {
          throw new ConflictError(`Cannot cancel purchase order with status ${locked.status}.`);
        }
        nextStatus = "CANCELLED";
        cancelledAt = new Date();
        auditAction = "procurement.purchase_order.cancelled";
        break;
    }

    const updated = await tx.updatePurchaseOrder(
      organizationId,
      purchaseOrderId,
      { status: nextStatus, ...(cancelledAt ? { cancelledAt } : {}) },
    );
    await recordAuditLog(tx, {
      organizationId,
      actorUserId,
      action: auditAction,
      entityType: "PurchaseOrder",
      entityId: purchaseOrderId,
      metadata: {
        orderNumber: locked.orderNumber,
        fromStatus: locked.status,
        toStatus: nextStatus,
        transitionAt: new Date().toISOString(),
        ...(reason ? { reason } : {}),
      },
    });
    return formatPoDto(updated);
  });
}

export async function cancelPurchaseOrderWithRunner(
  runner: ProcurementRunner,
  organizationId: string,
  actorUserId: string,
  purchaseOrderIdInput: string,
): Promise<PurchaseOrderDto> {
  const purchaseOrderId = requireIdentifier(
    purchaseOrderIdInput,
    "purchaseOrderId",
    "purchaseOrderId",
  );

  return runner.runTransaction(async (tx) => {
    const locked = await tx.lockPurchaseOrderById(organizationId, purchaseOrderId);
    if (!locked) {
      throw new NotFoundError("Purchase order not found in this organization.");
    }
    if (locked.status !== "DRAFT" && locked.status !== "ORDERED") {
      throw new ConflictError(
        `Cannot cancel purchase order with status ${locked.status}.`,
      );
    }

    const updated = await tx.updatePurchaseOrder(organizationId, purchaseOrderId, {
      status: "CANCELLED",
      cancelledAt: new Date(),
    });

    await recordAuditLog(tx, {
      organizationId,
      actorUserId,
      action: "procurement.purchase_order.cancelled",
      entityType: "PurchaseOrder",
      entityId: purchaseOrderId,
      metadata: { orderNumber: updated.orderNumber, previousStatus: locked.status },
    });

    return formatPoDto(updated);
  });
}

function buildGrnReplayOrConflict(
  existing: StoredGrnRow,
  po: StoredPurchaseOrderRow,
  expected: {
    purchaseOrderId: string;
    warehouseId: string;
    grnNumber: string;
    note: string | null;
    items: Array<{ purchaseOrderItemId: string; receivedQuantity: Decimal }>;
  },
): ReceiveGoodsResult {
  const sameHeader =
    existing.purchaseOrderId === expected.purchaseOrderId &&
    existing.warehouseId === expected.warehouseId &&
    existing.grnNumber === expected.grnNumber &&
    existing.note === expected.note &&
    existing.items.length === expected.items.length;

  let sameItems = sameHeader;
  if (sameHeader) {
    const byPoItem = new Map(
      existing.items.map((i) => [i.purchaseOrderItemId, i]),
    );
    for (const exp of expected.items) {
      const match = byPoItem.get(exp.purchaseOrderItemId);
      if (!match || !toDecimal(match.receivedQuantity).eq(exp.receivedQuantity)) {
        sameItems = false;
        break;
      }
    }
  }

  if (!sameItems) {
    throw new ConflictError(
      "Idempotency-Key was already used with different GRN parameters.",
    );
  }

  return {
    replayed: true,
    goodsReceivedNote: formatGrnDto(existing),
    purchaseOrder: formatPoDto(po),
    balances: [],
    movements: [],
  };
}

export async function receiveGoodsWithRunner(
  runner: ProcurementRunner,
  organizationId: string,
  actorUserId: string,
  input: CreateGoodsReceivedNoteInput,
): Promise<ReceiveGoodsResult> {
  const purchaseOrderId = requireIdentifier(
    input.purchaseOrderId,
    "purchaseOrderId",
    "purchaseOrderId",
  );
  const warehouseId = requireIdentifier(
    input.warehouseId,
    "warehouseId",
    "warehouseId",
  );
  const grnNumber = input.grnNumber.trim();
  const receivedAt = parseOptionalDate(input.receivedAt, "receivedAt") ?? new Date();
  const note = normalizeOptionalText(input.note);
  const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);

  if (!input.items || input.items.length === 0) {
    throw new ValidationError("GRN must contain at least one received item.", [
      { field: "items", message: "At least one item is required.", code: "EMPTY_ITEMS" },
    ]);
  }

  const seenPoItems = new Set<string>();
  const normalizedItems: Array<{
    purchaseOrderItemId: string;
    receivedQuantity: Decimal;
  }> = [];

  for (let i = 0; i < input.items.length; i += 1) {
    const raw = input.items[i];
    const poItemId = requireIdentifier(
      raw.purchaseOrderItemId,
      `items.${i}.purchaseOrderItemId`,
      "purchaseOrderItemId",
    );
    if (seenPoItems.has(poItemId)) {
      throw new ValidationError("Duplicate purchaseOrderItemId in GRN items.", [
        {
          field: `items.${i}.purchaseOrderItemId`,
          message: "Each purchase order item may appear only once per GRN.",
          code: "DUPLICATE_ITEM",
        },
      ]);
    }
    seenPoItems.add(poItemId);
    const qty = parsePositiveQuantity(
      raw.receivedQuantity,
      `items.${i}.receivedQuantity`,
    );
    normalizedItems.push({ purchaseOrderItemId: poItemId, receivedQuantity: qty });
  }

  try {
    return await runner.runTransaction(async (tx) => {
      if (idempotencyKey) {
        const existingGrn = await tx.findGrnByIdempotencyKey(
          organizationId,
          idempotencyKey,
        );
        if (existingGrn) {
          const po = await tx.findPurchaseOrderById(
            organizationId,
            existingGrn.purchaseOrderId,
          );
          if (!po) {
            throw new NotFoundError("Purchase order not found in this organization.");
          }
          return buildGrnReplayOrConflict(existingGrn, po, {
            purchaseOrderId,
            warehouseId,
            grnNumber,
            note,
            items: normalizedItems,
          });
        }
      }

      const duplicateGrn = await tx.findGrnByNumber(organizationId, grnNumber);
      if (duplicateGrn) {
        throw new ConflictError("A GRN with this grnNumber already exists.");
      }

      const lockedPo = await tx.lockPurchaseOrderById(
        organizationId,
        purchaseOrderId,
      );
      if (!lockedPo) {
        throw new NotFoundError("Purchase order not found in this organization.");
      }
      if (
        lockedPo.status !== "ORDERED" &&
        lockedPo.status !== "APPROVED" &&
        lockedPo.status !== "SENT_TO_SUPPLIER" &&
        lockedPo.status !== "PARTIALLY_RECEIVED"
      ) {
        throw new ConflictError(
          `Cannot receive goods for purchase order with status ${lockedPo.status}.`,
        );
      }

      const warehouse = await tx.findWarehouse(organizationId, warehouseId);
      if (!warehouse) {
        throw new NotFoundError("Warehouse not found in this organization.");
      }
      if (!warehouse.isActive) {
        throw new ConflictError("Warehouse must be active to receive goods.");
      }
      if (lockedPo.warehouseId && lockedPo.warehouseId !== warehouseId) {
        throw new ConflictError(
          "Goods must be received into the warehouse assigned to the purchase order.",
        );
      }

      const lockedItems = await tx.lockPurchaseOrderItems(
        organizationId,
        purchaseOrderId,
      );
      const poItemMap = new Map(lockedItems.map((item) => [item.id, item]));

      const plannedReceipts: Array<{
        poItem: StoredPurchaseOrderItemRow;
        receiveQty: Decimal;
        nextReceivedQty: Decimal;
      }> = [];

      for (const reqItem of normalizedItems) {
        const poItem = poItemMap.get(reqItem.purchaseOrderItemId);
        if (!poItem) {
          throw new NotFoundError(
            `Purchase order item ${reqItem.purchaseOrderItemId} not found on this purchase order.`,
          );
        }

        const remaining = poItem.orderedQuantity.minus(poItem.receivedQuantity);
        if (reqItem.receivedQuantity.gt(remaining)) {
          throw new ConflictError(
            `Received quantity (${formatDecimal(reqItem.receivedQuantity)}) exceeds remaining ordered quantity (${formatDecimal(remaining)}).`,
          );
        }

        plannedReceipts.push({
          poItem,
          receiveQty: reqItem.receivedQuantity,
          nextReceivedQty: poItem.receivedQuantity.plus(reqItem.receivedQuantity),
        });
      }

      // Lock inventory balances in deterministic sorted productId order to prevent deadlocks
      const sortedReceipts = [...plannedReceipts].sort((a, b) =>
        a.poItem.productId.localeCompare(b.poItem.productId),
      );

      const balances = [];
      const movements = [];
      const grnItemsInput: Array<{
        purchaseOrderItemId: string;
        productId: string;
        receivedQuantity: Decimal;
        stockMovementId: string;
      }> = [];

      for (const entry of sortedReceipts) {
        const lockedBal = await tx.ensureAndLockBalance(
          organizationId,
          entry.poItem.productId,
          warehouseId,
        );
        const nextQty = lockedBal.quantity.plus(entry.receiveQty);
        const updatedBal = await tx.updateBalanceQuantity(
          organizationId,
          entry.poItem.productId,
          warehouseId,
          nextQty,
        );

        const movement = await tx.createMovement({
          organizationId,
          productId: entry.poItem.productId,
          warehouseId,
          type: "INBOUND",
          direction: "IN",
          quantity: entry.receiveQty,
          balanceAfter: updatedBal.quantity,
          reference: `grn:${grnNumber}`,
          note,
          createdByUserId: actorUserId,
          transferGroupId: null,
          idempotencyKey: null,
        });

        const updatedPoItem = await tx.updatePurchaseOrderItemReceived(
          organizationId,
          entry.poItem.id,
          entry.nextReceivedQty,
        );
        poItemMap.set(updatedPoItem.id, updatedPoItem);

        balances.push(formatBalanceDto(updatedBal));
        movements.push(formatMovementDto(movement));
        grnItemsInput.push({
          purchaseOrderItemId: entry.poItem.id,
          productId: entry.poItem.productId,
          receivedQuantity: entry.receiveQty,
          stockMovementId: movement.id,
        });
      }

      const allFullyReceived = Array.from(poItemMap.values()).every((item) =>
        item.receivedQuantity.eq(item.orderedQuantity),
      );
      const nextPoStatus: PurchaseOrderStatus = allFullyReceived
        ? "RECEIVED"
        : "PARTIALLY_RECEIVED";

      const updatedPo = await tx.updatePurchaseOrder(
        organizationId,
        purchaseOrderId,
        { status: nextPoStatus },
      );

      const createdGrn = await tx.createGrn({
        organizationId,
        purchaseOrderId,
        warehouseId,
        grnNumber,
        receivedAt,
        receivedByUserId: actorUserId,
        note,
        idempotencyKey: idempotencyKey ?? null,
        items: grnItemsInput,
      });

      await recordAuditLog(tx, {
        organizationId,
        actorUserId,
        action: "procurement.grn.received",
        entityType: "GoodsReceivedNote",
        entityId: createdGrn.id,
        metadata: {
          grnNumber: createdGrn.grnNumber,
          purchaseOrderId: updatedPo.id,
          orderNumber: updatedPo.orderNumber,
          warehouseId,
          poStatusAfter: updatedPo.status,
          itemCount: createdGrn.items.length,
          idempotencyKey: idempotencyKey ?? null,
        },
      });

      return {
        replayed: false,
        goodsReceivedNote: formatGrnDto(createdGrn),
        purchaseOrder: formatPoDto(updatedPo),
        balances,
        movements,
      };
    });
  } catch (error) {
    if (idempotencyKey && isProcurementIdempotencyViolation(error)) {
      const existingGrn = await runner.findGrnByIdempotencyKey(
        organizationId,
        idempotencyKey,
      );
      if (existingGrn) {
        const po = await runner.findPurchaseOrderById(
          organizationId,
          existingGrn.purchaseOrderId,
        );
        if (po) {
          return buildGrnReplayOrConflict(existingGrn, po, {
            purchaseOrderId,
            warehouseId,
            grnNumber,
            note,
            items: normalizedItems,
          });
        }
      }
    }
    throw error;
  }
}

const PO_INCLUDE = {
  supplier: { select: { id: true, code: true, name: true } },
  warehouse: { select: { id: true, code: true, name: true } },
  items: {
    orderBy: { createdAt: "asc" as const },
    include: { product: { select: { id: true, sku: true, name: true } } },
  },
};

const GRN_INCLUDE = {
  purchaseOrder: {
    select: { id: true, orderNumber: true, status: true },
  },
  warehouse: { select: { id: true, code: true, name: true } },
  items: {
    orderBy: { createdAt: "asc" as const },
    include: { product: { select: { id: true, sku: true, name: true } } },
  },
};

export async function listPurchaseOrdersWithRepo(
  repo: PurchaseOrderReadRepository,
  organizationId: string,
  query: PurchaseOrderListQuery,
): Promise<PaginatedResult<PurchaseOrderDto>> {
  const search = query.search?.trim();
  const where: Record<string, unknown> = {
    organizationId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.supplierId ? { supplierId: query.supplierId.trim() } : {}),
    ...(query.warehouseId ? { warehouseId: query.warehouseId.trim() } : {}),
    ...(search
      ? {
          OR: [
            { orderNumber: { contains: search, mode: "insensitive" as const } },
            { note: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    repo.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: query.skip,
      take: query.take,
      include: PO_INCLUDE,
    }),
    repo.count({ where }),
  ]);

  return createPaginatedResult(rows.map(formatPoDto), total, query);
}

export async function getPurchaseOrderWithRepo(
  repo: PurchaseOrderReadRepository,
  organizationId: string,
  purchaseOrderIdInput: string,
): Promise<PurchaseOrderDto> {
  const purchaseOrderId = requireIdentifier(
    purchaseOrderIdInput,
    "purchaseOrderId",
    "purchaseOrderId",
  );
  const row = await repo.findFirst({
    where: { id: purchaseOrderId, organizationId },
    include: PO_INCLUDE,
  });
  if (!row) {
    throw new NotFoundError("Purchase order not found in this organization.");
  }
  return formatPoDto(row);
}

export async function listGoodsReceivedNotesWithRepo(
  repo: GoodsReceivedNoteReadRepository,
  organizationId: string,
  query: GoodsReceivedNoteListQuery,
): Promise<PaginatedResult<GoodsReceivedNoteDto>> {
  const search = query.search?.trim();
  const where: Record<string, unknown> = {
    organizationId,
    ...(query.purchaseOrderId
      ? { purchaseOrderId: query.purchaseOrderId.trim() }
      : {}),
    ...(query.warehouseId ? { warehouseId: query.warehouseId.trim() } : {}),
    ...(search
      ? {
          OR: [
            { grnNumber: { contains: search, mode: "insensitive" as const } },
            { note: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    repo.findMany({
      where,
      orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
      skip: query.skip,
      take: query.take,
      include: GRN_INCLUDE,
    }),
    repo.count({ where }),
  ]);

  return createPaginatedResult(rows.map(formatGrnDto), total, query);
}

export async function getGoodsReceivedNoteWithRepo(
  repo: GoodsReceivedNoteReadRepository,
  organizationId: string,
  grnIdInput: string,
): Promise<GoodsReceivedNoteDto> {
  const grnId = requireIdentifier(grnIdInput, "grnId", "grnId");
  const row = await repo.findFirst({
    where: { id: grnId, organizationId },
    include: GRN_INCLUDE,
  });
  if (!row) {
    throw new NotFoundError("Goods received note not found in this organization.");
  }
  return formatGrnDto(row);
}

async function getPrismaPoRepo(): Promise<PurchaseOrderReadRepository> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  return prisma.purchaseOrder as unknown as PurchaseOrderReadRepository;
}

async function getPrismaGrnRepo(): Promise<GoodsReceivedNoteReadRepository> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  return prisma.goodsReceivedNote as unknown as GoodsReceivedNoteReadRepository;
}

export async function listPurchaseOrdersForTenant(
  tenant: TenantContext,
  query: PurchaseOrderListQuery,
): Promise<PaginatedResult<PurchaseOrderDto>> {
  assertPermission(tenant, PERMISSIONS.PROCUREMENT_READ);
  const repo = await getPrismaPoRepo();
  return listPurchaseOrdersWithRepo(repo, tenant.organization.id, query);
}

export async function getPurchaseOrderForTenant(
  tenant: TenantContext,
  purchaseOrderId: string,
): Promise<PurchaseOrderDto> {
  assertPermission(tenant, PERMISSIONS.PROCUREMENT_READ);
  const repo = await getPrismaPoRepo();
  return getPurchaseOrderWithRepo(repo, tenant.organization.id, purchaseOrderId);
}

export async function createPurchaseOrderForTenant(
  tenant: TenantContext,
  input: CreatePurchaseOrderInput,
): Promise<PurchaseOrderMutationResult> {
  assertPermission(tenant, PERMISSIONS.PROCUREMENT_WRITE);
  const runner = await createPrismaProcurementRunner();
  return createPurchaseOrderWithRunner(
    runner,
    tenant.organization.id,
    tenant.user.id,
    input,
  );
}

export async function updatePurchaseOrderForTenant(
  tenant: TenantContext,
  purchaseOrderId: string,
  input: UpdatePurchaseOrderInput,
): Promise<PurchaseOrderDto> {
  assertPermission(tenant, PERMISSIONS.PROCUREMENT_WRITE);
  const runner = await createPrismaProcurementRunner();
  return updatePurchaseOrderWithRunner(
    runner,
    tenant.organization.id,
    tenant.user.id,
    purchaseOrderId,
    input,
  );
}

export async function submitPurchaseOrderForTenant(
  tenant: TenantContext,
  purchaseOrderId: string,
): Promise<PurchaseOrderDto> {
  assertPermission(tenant, PERMISSIONS.PROCUREMENT_WRITE);
  const runner = await createPrismaProcurementRunner();
  return submitPurchaseOrderWithRunner(
    runner,
    tenant.organization.id,
    tenant.user.id,
    purchaseOrderId,
  );
}

export async function transitionPurchaseOrderForTenant(
  tenant: TenantContext,
  purchaseOrderId: string,
  input: PurchaseOrderTransitionInput,
): Promise<PurchaseOrderDto> {
  const permission = input.action === "APPROVE" || input.action === "REJECT"
    ? "PURCHASE_ORDER_APPROVE"
    : PERMISSIONS.PROCUREMENT_WRITE;
  assertPermission(tenant, permission);
  const runner = await createPrismaProcurementRunner();
  return transitionPurchaseOrderWithRunner(
    runner,
    tenant.organization.id,
    tenant.user.id,
    purchaseOrderId,
    input,
  );
}

export async function cancelPurchaseOrderForTenant(
  tenant: TenantContext,
  purchaseOrderId: string,
): Promise<PurchaseOrderDto> {
  assertPermission(tenant, PERMISSIONS.PROCUREMENT_WRITE);
  const runner = await createPrismaProcurementRunner();
  return cancelPurchaseOrderWithRunner(
    runner,
    tenant.organization.id,
    tenant.user.id,
    purchaseOrderId,
  );
}

export async function listGoodsReceivedNotesForTenant(
  tenant: TenantContext,
  query: GoodsReceivedNoteListQuery,
): Promise<PaginatedResult<GoodsReceivedNoteDto>> {
  assertPermission(tenant, PERMISSIONS.PROCUREMENT_READ);
  const repo = await getPrismaGrnRepo();
  return listGoodsReceivedNotesWithRepo(repo, tenant.organization.id, query);
}

export async function getGoodsReceivedNoteForTenant(
  tenant: TenantContext,
  grnId: string,
): Promise<GoodsReceivedNoteDto> {
  assertPermission(tenant, PERMISSIONS.PROCUREMENT_READ);
  const repo = await getPrismaGrnRepo();
  return getGoodsReceivedNoteWithRepo(repo, tenant.organization.id, grnId);
}

export async function receiveGoodsForTenant(
  tenant: TenantContext,
  input: CreateGoodsReceivedNoteInput,
): Promise<ReceiveGoodsResult> {
  assertPermission(tenant, PERMISSIONS.PROCUREMENT_RECEIVE);
  const runner = await createPrismaProcurementRunner();
  return receiveGoodsWithRunner(
    runner,
    tenant.organization.id,
    tenant.user.id,
    input,
  );
}
