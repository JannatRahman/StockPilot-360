import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";
import { assertFinancePermission } from "@/server/modules/finance/auth";
import { FinanceServiceError } from "@/server/modules/finance/errors";
import { formatScaledDecimal, parseScaledDecimal } from "@/server/modules/finance/decimal";
import { parseUtcIsoDate } from "@/server/modules/finance/ap-math";

export interface RequisitionItemInput {
  productId: string;
  quantity: string;
  estimatedUnitPrice?: string;
}

export interface CreatePurchaseRequisitionInput {
  title: string;
  notes?: string | null;
  warehouseId: string;
  requiredDate: string;
  items: RequisitionItemInput[];
}

export type PurchaseRequisitionListQuery = {
  search?: string | null;
  status?: string | null;
  warehouseId?: string | null;
  page?: number;
  pageSize?: number;
};

export interface RecordSupplierQuotationInput {
  requisitionId: string;
  supplierId: string;
  quotationNumber: string;
  currencyCode: string;
  items: Array<{ requisitionItemId: string; quantity: string; unitPrice: string }>;
}

export function purchaseOrderUnitCostFromQuotation(unitPrice: string): string {
  const quotationPrice = parseScaledDecimal(unitPrice, 6);
  if (quotationPrice < BigInt(0)) {
    throw new FinanceServiceError(422, "INVALID_QUOTATION_PRICE", "Quotation unit price cannot be negative.");
  }

  const purchaseOrderPrice = parseScaledDecimal(unitPrice, 4);
  const maxPurchaseOrderPrice = parseScaledDecimal("99999999999999.9999", 4);
  if (purchaseOrderPrice > maxPurchaseOrderPrice) {
    throw new FinanceServiceError(422, "PURCHASE_ORDER_UNIT_COST_OVERFLOW", "Quotation unit price rounds beyond the supported purchase order cost range.");
  }
  return formatScaledDecimal(purchaseOrderPrice, 4);
}

const requisitionInclude = {
  warehouse: { select: { id: true, name: true } },
  items: { include: { product: { select: { id: true, sku: true, name: true } } }, orderBy: { id: "asc" as const } },
  quotations: { include: { supplier: { select: { id: true, name: true, defaultCurrency: true } }, items: true }, orderBy: { createdAt: "asc" as const } },
} as const;

function parseRequiredDate(value: string): Date {
  try { return parseUtcIsoDate(value); }
  catch { throw new FinanceServiceError(400, "INVALID_REQUIRED_DATE", "Required date must use YYYY-MM-DD format."); }
}

function validateItems(items: RequisitionItemInput[]): void {
  if (!Array.isArray(items) || items.length === 0) throw new FinanceServiceError(400, "REQUISITION_ITEMS_REQUIRED", "At least one requisition item is required.");
  for (const item of items) {
    if (!item.productId?.trim()) throw new FinanceServiceError(400, "PRODUCT_REQUIRED", "Each requisition item requires a product.");
    try {
      if (parseScaledDecimal(item.quantity, 4) <= BigInt(0)) throw new Error("invalid");
      if (parseScaledDecimal(item.estimatedUnitPrice ?? "0", 6) < BigInt(0)) throw new Error("invalid");
    } catch {
      throw new FinanceServiceError(400, "INVALID_REQUISITION_AMOUNT", "Requisition quantities must be positive and estimated unit prices cannot be negative.");
    }
  }
}

async function assertReferences(
  tx: Prisma.TransactionClient,
  organizationId: string,
  warehouseId: string,
  items: RequisitionItemInput[],
): Promise<void> {
  const warehouse = await tx.warehouse.findUnique({ where: { organizationId_id: { organizationId, id: warehouseId } }, select: { id: true, isActive: true } });
  if (!warehouse) throw new FinanceServiceError(404, "WAREHOUSE_NOT_FOUND", "Warehouse not found in this organization.");
  if (!warehouse.isActive) throw new FinanceServiceError(422, "WAREHOUSE_INACTIVE", "Requisition warehouse must be active.");
  const productIds = [...new Set(items.map((item) => item.productId))];
  const products = await tx.product.findMany({ where: { organizationId, id: { in: productIds }, status: "ACTIVE" }, select: { id: true } });
  const activeIds = new Set(products.map((product) => product.id));
  const missing = productIds.find((id) => !activeIds.has(id));
  if (missing) throw new FinanceServiceError(404, "PRODUCT_NOT_FOUND", `Active product ${missing} was not found in this organization.`);
}

async function loadById(tx: Prisma.TransactionClient, organizationId: string, requisitionId: string) {
  return tx.purchaseRequisition.findUnique({ where: { organizationId_id: { organizationId, id: requisitionId } }, include: requisitionInclude });
}

async function lockRequisition(tx: Prisma.TransactionClient, organizationId: string, requisitionId: string): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "PurchaseRequisition"
    WHERE "organizationId" = ${organizationId} AND "id" = ${requisitionId}
    FOR UPDATE
  `;
  if (rows.length === 0) throw new FinanceServiceError(404, "REQUISITION_NOT_FOUND", "Purchase requisition not found in this organization.");
}

async function recordHistory(
  tx: Prisma.TransactionClient,
  actor: VerifiedFinanceActor,
  requisitionId: string,
  action: string,
  fromStatus: "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED" | "CONVERTED" | "CANCELLED" | null,
  toStatus: "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED" | "CONVERTED" | "CANCELLED",
  reason?: string | null,
) {
  await tx.purchaseRequisitionHistory.create({ data: { organizationId: actor.organizationId, requisitionId, actorUserId: actor.userId, action, fromStatus, toStatus, reason: reason ?? null } });
}

export async function listPurchaseRequisitions(prisma: PrismaClient, actor: VerifiedFinanceActor, query: PurchaseRequisitionListQuery = {}) {
  const page = Math.max(1, Math.floor(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(query.pageSize ?? 25)));
  const status = ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED", "CONVERTED", "CANCELLED"].includes(query.status ?? "") ? query.status as Prisma.PurchaseRequisitionWhereInput["status"] : undefined;
  const search = query.search?.trim();
  const where: Prisma.PurchaseRequisitionWhereInput = {
    organizationId: actor.organizationId,
    ...(status ? { status } : {}),
    ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
    ...(search ? { OR: [{ requisitionNumber: { contains: search, mode: "insensitive" } }, { title: { contains: search, mode: "insensitive" } }] } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.purchaseRequisition.findMany({ where, include: requisitionInclude, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize }),
    prisma.purchaseRequisition.count({ where }),
  ]);
  return { items, total, page, pageSize };
}

export async function getPurchaseRequisitionById(prisma: PrismaClient, actor: VerifiedFinanceActor, requisitionId: string) {
  const requisition = await loadById(prisma as unknown as Prisma.TransactionClient, actor.organizationId, requisitionId);
  if (!requisition) throw new FinanceServiceError(404, "REQUISITION_NOT_FOUND", "Purchase requisition not found in this organization.");
  return requisition;
}

export async function createPurchaseRequisition(prisma: PrismaClient, actor: VerifiedFinanceActor, input: CreatePurchaseRequisitionInput) {
  assertFinancePermission(actor, "PURCHASE_REQUISITION_WRITE", { isMutation: true });
  const title = input.title.trim();
  if (!title) throw new FinanceServiceError(400, "TITLE_REQUIRED", "Requisition title is required.");
  validateItems(input.items);
  const requiredDate = parseRequiredDate(input.requiredDate);
  return prisma.$transaction(async (tx) => {
    await assertReferences(tx, actor.organizationId, input.warehouseId, input.items);
    const requisitionNumber = `REQ-${randomUUID()}`;
    const requisition = await tx.purchaseRequisition.create({ data: {
      organizationId: actor.organizationId, requisitionNumber, title, warehouseId: input.warehouseId,
      requestedByUserId: actor.userId, requiredDate, notes: input.notes?.trim() || null,
      items: { create: input.items.map((item) => ({ organizationId: actor.organizationId, productId: item.productId, quantity: item.quantity, estimatedUnitPrice: item.estimatedUnitPrice ?? "0" })) },
    }, include: requisitionInclude });
    await recordHistory(tx, actor, requisition.id, "CREATED", null, "DRAFT");
    await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, action: "procurement.requisition.created", entityType: "PurchaseRequisition", entityId: requisition.id, metadata: { requisitionNumber } } });
    return requisition;
  });
}

export async function updatePurchaseRequisition(prisma: PrismaClient, actor: VerifiedFinanceActor, requisitionId: string, input: Partial<CreatePurchaseRequisitionInput>) {
  assertFinancePermission(actor, "PURCHASE_REQUISITION_WRITE", { isMutation: true });
  return prisma.$transaction(async (tx) => {
    await lockRequisition(tx, actor.organizationId, requisitionId);
    const current = await loadById(tx, actor.organizationId, requisitionId);
    if (!current) throw new FinanceServiceError(404, "REQUISITION_NOT_FOUND", "Purchase requisition not found in this organization.");
    if (current.requestedByUserId !== actor.userId) throw new FinanceServiceError(403, "REQUESTER_REQUIRED", "Only the requisition requester can edit this draft.");
    if (current.status !== "DRAFT") throw new FinanceServiceError(422, "INVALID_STATUS_TRANSITION", "Only DRAFT requisitions can be edited.");
    const items = input.items ?? current.items.map((item) => ({ productId: item.productId, quantity: item.quantity.toString(), estimatedUnitPrice: item.estimatedUnitPrice.toString() }));
    validateItems(items);
    const warehouseId = input.warehouseId ?? current.warehouseId;
    await assertReferences(tx, actor.organizationId, warehouseId, items);
    const title = input.title === undefined ? current.title : input.title.trim();
    if (!title) throw new FinanceServiceError(400, "TITLE_REQUIRED", "Requisition title is required.");
    const requiredDate = input.requiredDate === undefined ? current.requiredDate : parseRequiredDate(input.requiredDate);
    const updated = await tx.purchaseRequisition.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: current.id } }, data: {
      title, notes: input.notes === undefined ? current.notes : input.notes?.trim() || null,
      warehouseId, requiredDate,
      ...(input.items ? { items: { deleteMany: {}, create: items.map((item) => ({ organizationId: actor.organizationId, productId: item.productId, quantity: item.quantity, estimatedUnitPrice: item.estimatedUnitPrice ?? "0" })) } } : {}),
    }, include: requisitionInclude });
    await recordHistory(tx, actor, current.id, "UPDATED", "DRAFT", "DRAFT");
    return updated;
  });
}

export async function submitPurchaseRequisition(prisma: PrismaClient, actor: VerifiedFinanceActor, requisitionId: string) {
  assertFinancePermission(actor, "PURCHASE_REQUISITION_WRITE", { isMutation: true });
  return prisma.$transaction(async (tx) => {
    await lockRequisition(tx, actor.organizationId, requisitionId);
    const current = await loadById(tx, actor.organizationId, requisitionId);
    if (!current) throw new FinanceServiceError(404, "REQUISITION_NOT_FOUND", "Purchase requisition not found in this organization.");
    if (current.requestedByUserId !== actor.userId) throw new FinanceServiceError(403, "REQUESTER_REQUIRED", "Only the requisition requester can submit this draft.");
    if (current.status !== "DRAFT") throw new FinanceServiceError(422, "INVALID_STATUS_TRANSITION", `Only DRAFT requisitions can be submitted (current status: ${current.status}).`);
    if (current.items.length === 0) throw new FinanceServiceError(422, "REQUISITION_ITEMS_REQUIRED", "A requisition must contain at least one item before submission.");
    const updated = await tx.purchaseRequisition.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: current.id } }, data: { status: "SUBMITTED", submittedAt: new Date() }, include: requisitionInclude });
    await recordHistory(tx, actor, current.id, "SUBMITTED", "DRAFT", "SUBMITTED");
    return updated;
  });
}

export async function decidePurchaseRequisition(prisma: PrismaClient, actor: VerifiedFinanceActor, requisitionId: string, decision: "APPROVE" | "REJECT", reason?: string) {
  assertFinancePermission(actor, "PURCHASE_REQUISITION_APPROVE", { isMutation: true });
  if (decision === "REJECT" && !reason?.trim()) throw new FinanceServiceError(400, "REJECTION_REASON_REQUIRED", "A reason is required when rejecting a requisition.");
  return prisma.$transaction(async (tx) => {
    await lockRequisition(tx, actor.organizationId, requisitionId);
    const current = await loadById(tx, actor.organizationId, requisitionId);
    if (!current) throw new FinanceServiceError(404, "REQUISITION_NOT_FOUND", "Purchase requisition not found in this organization.");
    if (current.status !== "SUBMITTED") throw new FinanceServiceError(422, "INVALID_STATUS_TRANSITION", `Only SUBMITTED requisitions can be decided (current status: ${current.status}).`);
    if (current.requestedByUserId === actor.userId) throw new FinanceServiceError(403, "REQUESTER_CANNOT_APPROVE", "The requester cannot approve or reject their own requisition.");
    const status = decision === "APPROVE" ? "APPROVED" : "REJECTED";
    const updated = await tx.purchaseRequisition.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: current.id } }, data: { status, decidedByUserId: actor.userId, decidedAt: new Date(), decisionReason: decision === "REJECT" ? reason!.trim() : null }, include: requisitionInclude });
    await recordHistory(tx, actor, current.id, decision === "APPROVE" ? "APPROVED" : "REJECTED", "SUBMITTED", status, decision === "REJECT" ? reason!.trim() : null);
    await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, action: `procurement.requisition.${decision.toLowerCase()}`, entityType: "PurchaseRequisition", entityId: current.id, metadata: { requisitionNumber: current.requisitionNumber, reason: decision === "REJECT" ? reason!.trim() : null } } });
    return updated;
  });
}

export async function recordSupplierQuotation(prisma: PrismaClient, actor: VerifiedFinanceActor, input: RecordSupplierQuotationInput) {
  assertFinancePermission(actor, "SUPPLIER_QUOTATION_WRITE", { isMutation: true });
  const quotationNumber = input.quotationNumber.trim();
  const currencyCode = input.currencyCode.trim().toUpperCase();
  if (!quotationNumber) throw new FinanceServiceError(400, "QUOTATION_NUMBER_REQUIRED", "Quotation number is required.");
  if (!/^[A-Z]{3}$/.test(currencyCode)) throw new FinanceServiceError(400, "INVALID_CURRENCY", "Currency must be a three-letter code.");
  if (!Array.isArray(input.items) || input.items.length === 0) throw new FinanceServiceError(400, "QUOTATION_ITEMS_REQUIRED", "Quotation prices are required for every requisition item.");
  for (const item of input.items) {
    try {
      if (parseScaledDecimal(item.quantity, 4) <= BigInt(0) || parseScaledDecimal(item.unitPrice, 6) <= BigInt(0)) throw new Error("invalid");
    } catch {
      throw new FinanceServiceError(400, "INVALID_QUOTATION_AMOUNT", "Quotation quantities and unit prices must be positive.");
    }
  }
  return prisma.$transaction(async (tx) => {
    await lockRequisition(tx, actor.organizationId, input.requisitionId);
    const current = await loadById(tx, actor.organizationId, input.requisitionId);
    if (!current) throw new FinanceServiceError(404, "REQUISITION_NOT_FOUND", "Purchase requisition not found in this organization.");
    if (current.status !== "APPROVED") throw new FinanceServiceError(422, "INVALID_STATUS_TRANSITION", "Quotations can only be recorded for approved requisitions.");
    const supplier = await tx.supplier.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: input.supplierId } }, select: { id: true, isActive: true } });
    if (!supplier) throw new FinanceServiceError(404, "SUPPLIER_NOT_FOUND", "Supplier not found in this organization.");
    if (!supplier.isActive) throw new FinanceServiceError(422, "SUPPLIER_INACTIVE", "Supplier must be active to submit a quotation.");
    const requiredItems = new Map(current.items.map((item) => [item.id, item.quantity.toString()]));
    if (input.items.length !== requiredItems.size || new Set(input.items.map((item) => item.requisitionItemId)).size !== requiredItems.size) throw new FinanceServiceError(400, "QUOTATION_ITEMS_MISMATCH", "A quotation must include each requisition item exactly once.");
    for (const item of input.items) {
      const requiredQuantity = requiredItems.get(item.requisitionItemId);
      if (requiredQuantity === undefined || parseScaledDecimal(requiredQuantity, 4) !== parseScaledDecimal(item.quantity, 4)) throw new FinanceServiceError(400, "QUOTATION_ITEMS_MISMATCH", "Quotation item IDs and quantities must match the requisition.");
    }
    const quotation = await tx.supplierQuotation.create({ data: {
      organizationId: actor.organizationId, requisitionId: current.id, supplierId: supplier.id,
      quotationNumber, currencyCode, submittedByUserId: actor.userId,
      items: { create: input.items.map((item) => ({ organizationId: actor.organizationId, requisitionItemId: item.requisitionItemId, quantity: item.quantity, unitPrice: item.unitPrice })) },
    }, include: { supplier: { select: { id: true, name: true, defaultCurrency: true } }, items: true } });
    await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, action: "procurement.requisition.quotation_recorded", entityType: "SupplierQuotation", entityId: quotation.id, metadata: { requisitionNumber: current.requisitionNumber, quotationNumber } } });
    return quotation;
  });
}

export async function generatePurchaseOrderFromQuotation(prisma: PrismaClient, actor: VerifiedFinanceActor, requisitionId: string, quotationId: string, orderNumber: string) {
  assertFinancePermission(actor, "PURCHASE_ORDER_WRITE", { isMutation: true });
  const normalizedOrderNumber = orderNumber.trim();
  if (!normalizedOrderNumber) throw new FinanceServiceError(400, "ORDER_NUMBER_REQUIRED", "Purchase order number is required.");
  return prisma.$transaction(async (tx) => {
    await lockRequisition(tx, actor.organizationId, requisitionId);
    const current = await loadById(tx, actor.organizationId, requisitionId);
    if (!current) throw new FinanceServiceError(404, "REQUISITION_NOT_FOUND", "Purchase requisition not found in this organization.");
    if (current.status !== "APPROVED" || current.purchaseOrderId) throw new FinanceServiceError(422, "INVALID_STATUS_TRANSITION", "A purchase order can only be generated once from an approved requisition.");
    const quotation = await tx.supplierQuotation.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: quotationId } }, include: { items: true } });
    if (!quotation || quotation.requisitionId !== current.id) throw new FinanceServiceError(404, "QUOTATION_NOT_FOUND", "Quotation not found for this requisition and organization.");
    if (quotation.items.length !== current.items.length || quotation.items.some((quoteItem) => {
      const requisitionItem = current.items.find((item) => item.id === quoteItem.requisitionItemId);
      return !requisitionItem || parseScaledDecimal(requisitionItem.quantity.toString(), 4) !== parseScaledDecimal(quoteItem.quantity.toString(), 4);
    })) throw new FinanceServiceError(422, "QUOTATION_ITEMS_MISMATCH", "Quotation must cover every requisition item with its requested quantity.");
    const convertedItems = quotation.items.map((item) => ({
      organizationId: actor.organizationId,
      productId: current.items.find((reqItem) => reqItem.id === item.requisitionItemId)!.productId,
      orderedQuantity: item.quantity,
      quotationUnitPrice: item.unitPrice.toString(),
      unitCost: purchaseOrderUnitCostFromQuotation(item.unitPrice.toString()),
    }));
    const po = await tx.purchaseOrder.create({ data: {
      organizationId: actor.organizationId, supplierId: quotation.supplierId, warehouseId: current.warehouseId,
      orderNumber: normalizedOrderNumber, status: "DRAFT", createdByUserId: actor.userId,
      note: `Generated from requisition ${current.requisitionNumber} and quotation ${quotation.quotationNumber}`,
      items: { create: convertedItems.map(({ organizationId, productId, orderedQuantity, unitCost }) => ({ organizationId, productId, orderedQuantity, unitCost })) },
    } });
    await tx.supplierQuotation.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: quotation.id } }, data: { selectedAt: new Date() } });
    await tx.purchaseRequisition.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: current.id } }, data: { status: "CONVERTED", purchaseOrderId: po.id } });
    await recordHistory(tx, actor, current.id, "CONVERTED", "APPROVED", "CONVERTED");
    await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, action: "procurement.requisition.converted", entityType: "PurchaseRequisition", entityId: current.id, metadata: { requisitionNumber: current.requisitionNumber, purchaseOrderId: po.id, quotationId: quotation.id, quotationCurrencyCode: quotation.currencyCode, unitCostConversions: convertedItems.map(({ productId, quotationUnitPrice, unitCost }) => ({ productId, quotationUnitPrice, unitCost })) } } });
    return po;
  });
}
