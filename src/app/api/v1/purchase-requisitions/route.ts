import { z } from "zod";
import { PurchaseRequisitionStatus } from "@/generated/prisma/enums";
import {
  coreApiErrorResponse,
  requireVerifiedOrgMember,
} from "@/server/modules/core/auth-session";
import { assertFinancePermission } from "@/server/modules/finance/auth";
import {
  FinanceServiceError,
  financeErrorResponse,
} from "@/server/modules/finance/errors";
import { getPrisma } from "@/server/shared/database/prisma";

const positiveQuantity = z.string().regex(/^\d+(?:\.\d{1,4})?$/).refine((v) => Number(v) > 0);
const positivePrice = z.string().regex(/^\d+(?:\.\d{1,6})?$/).refine((v) => Number(v) > 0);
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const decimalEquals = (left: { toString(): string } | string, right: { toString(): string } | string) => {
  const normalize = (value: { toString(): string } | string) => {
    const [whole, fraction = ""] = value.toString().split(".");
    return `${whole.replace(/^0+(?=\d)/, "")}.${fraction.replace(/0+$/, "") || "0"}`;
  };
  return normalize(left) === normalize(right);
};

const createSchema = z.object({
  action: z.literal("CREATE"),
  organizationId: z.string().trim().min(1),
  title: z.string().trim().min(1).max(160),
  warehouseId: z.string().trim().min(1),
  requiredDate: dateOnly,
  notes: z.string().trim().max(2000).optional().nullable(),
  items: z.array(z.object({
    productId: z.string().trim().min(1),
    quantity: positiveQuantity,
    estimatedUnitPrice: z.string().regex(/^\d+(?:\.\d{1,6})?$/),
  })).min(1),
}).superRefine((value, context) => {
  if (new Set(value.items.map((item) => item.productId)).size !== value.items.length) {
    context.addIssue({ code: "custom", path: ["items"], message: "Each product may appear once per requisition." });
  }
});

const quoteSchema = z.object({
  action: z.literal("QUOTE"),
  organizationId: z.string().trim().min(1),
  requisitionId: z.string().trim().min(1),
  supplierId: z.string().trim().min(1),
  quotationNumber: z.string().trim().min(1).max(100),
  currencyCode: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  validUntil: dateOnly.nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  items: z.array(z.object({
    requisitionItemId: z.string().trim().min(1),
    quantity: positiveQuantity,
    unitPrice: positivePrice,
  })).min(1),
}).superRefine((value, context) => {
  if (new Set(value.items.map((item) => item.requisitionItemId)).size !== value.items.length) {
    context.addIssue({ code: "custom", path: ["items"], message: "Each requisition item may appear once per quotation." });
  }
});

const generateSchema = z.object({
  action: z.literal("GENERATE_PO"),
  organizationId: z.string().trim().min(1),
  requisitionId: z.string().trim().min(1),
  quotationId: z.string().trim().min(1),
  poNumber: z.string().trim().min(1).max(100),
});
const patchSchema = z.object({
  organizationId: z.string().trim().min(1),
  requisitionId: z.string().trim().min(1),
  action: z.enum(["SUBMIT", "APPROVE", "REJECT"]),
  reason: z.string().trim().max(1000).nullable().optional(),
}).superRefine((value, context) => {
  if (value.action === "REJECT" && !value.reason?.trim()) {
    context.addIssue({ code: "custom", path: ["reason"], message: "A rejection reason is required." });
  }
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const actor = await requireVerifiedOrgMember(request.headers, url.searchParams.get("organizationId") ?? "");
    const items = await getPrisma().purchaseRequisition.findMany({
      where: { organizationId: actor.organizationId },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      include: {
        warehouse: { select: { id: true, name: true } },
        items: { include: { product: { select: { id: true, sku: true, name: true } } } },
        quotations: { include: { supplier: { select: { id: true, name: true, code: true, defaultCurrency: true } }, items: true } },
        history: { orderBy: { createdAt: "asc" } },
      },
    });
    const status = url.searchParams.get("status");
    return Response.json({ items: status && status in PurchaseRequisitionStatus ? items.filter((item) => item.status === status) : items });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const base = z.object({ action: z.string(), organizationId: z.string().trim().min(1) }).safeParse(body);
    if (!base.success) return Response.json({ error: "Validation failed" }, { status: 400 });
    const actor = await requireVerifiedOrgMember(request.headers, base.data.organizationId);
    const prisma = getPrisma();

    if (base.data.action === "CREATE") {
      const parsed = createSchema.safeParse(body);
      if (!parsed.success) return Response.json({ error: "Validation failed", details: parsed.error.flatten() }, { status: 400 });
      assertFinancePermission(actor, "PURCHASE_REQUISITION_WRITE", { isMutation: true });
      const requisition = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${actor.organizationId} FOR UPDATE`;
        const count = await tx.purchaseRequisition.count({ where: { organizationId: actor.organizationId } });
        const created = await tx.purchaseRequisition.create({
          data: {
            organizationId: actor.organizationId,
            requisitionNumber: `PR-${String(count + 1).padStart(6, "0")}`,
            title: parsed.data.title,
            warehouseId: parsed.data.warehouseId,
            requestedByUserId: actor.userId,
            requiredDate: new Date(`${parsed.data.requiredDate}T00:00:00.000Z`),
            notes: parsed.data.notes ?? null,
            items: { create: parsed.data.items.map((item) => ({ organizationId: actor.organizationId, productId: item.productId, quantity: item.quantity, estimatedUnitPrice: item.estimatedUnitPrice })) },
          },
        });
        await tx.purchaseRequisitionHistory.create({ data: { organizationId: actor.organizationId, requisitionId: created.id, actorUserId: actor.userId, action: "CREATE", toStatus: "DRAFT" } });
        await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, actorName: actor.name, actorRole: actor.roleKeys.join(","), action: "CREATE_PURCHASE_REQUISITION", resourceType: "PurchaseRequisition", resourceId: created.id, status: "SUCCESS" } });
        return created;
      });
      return Response.json({ requisition }, { status: 201 });
    }

    if (base.data.action === "QUOTE") {
      const parsed = quoteSchema.safeParse(body);
      if (!parsed.success) return Response.json({ error: "Validation failed", details: parsed.error.flatten() }, { status: 400 });
      assertFinancePermission(actor, "SUPPLIER_QUOTATION_WRITE", { isMutation: true });
      const quotation = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "PurchaseRequisition" WHERE "organizationId" = ${actor.organizationId} AND "id" = ${parsed.data.requisitionId} FOR UPDATE`;
        const requisition = await tx.purchaseRequisition.findUnique({
          where: { organizationId_id: { organizationId: actor.organizationId, id: parsed.data.requisitionId } },
          include: { items: true, quotations: { select: { currencyCode: true } } },
        });
        if (!requisition || requisition.status !== "APPROVED") throw new FinanceServiceError(409, "REQUISITION_NOT_APPROVED", "Quotations require an approved requisition.");
        const requestedItemIds = new Set(requisition.items.map((item) => item.id));
        if (parsed.data.items.length !== requestedItemIds.size || parsed.data.items.some((item) => !requestedItemIds.has(item.requisitionItemId))) {
          throw new FinanceServiceError(400, "INVALID_QUOTATION_LINES", "Quotation lines must match every requisition item exactly.");
        }
        if (parsed.data.items.some((quoteItem) => {
          const requisitionItem = requisition.items.find((item) => item.id === quoteItem.requisitionItemId);
          return !requisitionItem || !decimalEquals(quoteItem.quantity, requisitionItem.quantity);
        })) throw new FinanceServiceError(400, "QUOTATION_QUANTITY_MISMATCH", "Quoted quantities must match the requisition quantities.");
        const supplier = await tx.supplier.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: parsed.data.supplierId } } });
        if (!supplier || supplier.status !== "ACTIVE") throw new FinanceServiceError(400, "INVALID_SUPPLIER", "Supplier must be active and belong to this organization.");
        const org = await tx.organization.findUnique({ where: { id: actor.organizationId }, select: { baseCurrencyCode: true } });
        const comparisonCurrency = org?.baseCurrencyCode ?? requisition.quotations[0]?.currencyCode ?? supplier.defaultCurrency;
        if (comparisonCurrency && parsed.data.currencyCode !== comparisonCurrency) {
          throw new FinanceServiceError(400, "CURRENCY_MISMATCH", `Quotation currency must be ${comparisonCurrency} for this requisition.`);
        }
        const currency = await tx.currency.findUnique({ where: { code: parsed.data.currencyCode } });
        if (!currency?.isActive) throw new FinanceServiceError(400, "UNSUPPORTED_CURRENCY", "Quotation currency is not active or supported.");
        const created = await tx.supplierQuotation.create({
          data: {
            organizationId: actor.organizationId,
            requisitionId: requisition.id,
            supplierId: supplier.id,
            quotationNumber: parsed.data.quotationNumber,
            currencyCode: currency.code,
            validUntil: parsed.data.validUntil ? new Date(`${parsed.data.validUntil}T00:00:00.000Z`) : null,
            notes: parsed.data.notes ?? null,
            submittedByUserId: actor.userId,
            items: { create: parsed.data.items.map((item) => ({ organizationId: actor.organizationId, requisitionItemId: item.requisitionItemId, quantity: item.quantity, unitPrice: item.unitPrice })) },
          },
          include: { items: true },
        });
        await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, actorName: actor.name, actorRole: actor.roleKeys.join(","), action: "RECORD_SUPPLIER_QUOTATION", resourceType: "SupplierQuotation", resourceId: created.id, status: "SUCCESS" } });
        return created;
      }, { isolationLevel: "ReadCommitted" });
      return Response.json({ quotation }, { status: 201 });
    }

    if (base.data.action === "GENERATE_PO") {
      const parsed = generateSchema.safeParse(body);
      if (!parsed.success) return Response.json({ error: "Validation failed", details: parsed.error.flatten() }, { status: 400 });
      assertFinancePermission(actor, "PURCHASE_ORDER_WRITE", { isMutation: true });
      const purchaseOrder = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "PurchaseRequisition" WHERE "organizationId" = ${actor.organizationId} AND "id" = ${parsed.data.requisitionId} FOR UPDATE`;
        const requisition = await tx.purchaseRequisition.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: parsed.data.requisitionId } }, include: { items: true } });
        if (!requisition || requisition.status !== "APPROVED" || requisition.purchaseOrderId) throw new FinanceServiceError(409, "INVALID_PO_GENERATION", "Requisition is not eligible for PO generation.");
        const quotation = await tx.supplierQuotation.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: parsed.data.quotationId } }, include: { items: true } });
        const requiredIds = new Set(requisition.items.map((item) => item.id));
        if (!quotation || quotation.requisitionId !== requisition.id || quotation.items.length !== requiredIds.size || quotation.items.some((item) => {
          const requisitionItem = requisition.items.find((candidate) => candidate.id === item.requisitionItemId);
          return !requiredIds.has(item.requisitionItemId) || !requisitionItem || !decimalEquals(item.quantity, requisitionItem.quantity);
        })) {
          throw new FinanceServiceError(400, "INVALID_QUOTATION", "Quotation does not exactly match this requisition.");
        }
        if (quotation.validUntil && quotation.validUntil.toISOString().slice(0, 10) < new Date().toISOString().slice(0, 10)) throw new FinanceServiceError(409, "QUOTATION_EXPIRED", "Selected quotation has expired.");
        const prices = new Map(quotation.items.map((item) => [item.requisitionItemId, item.unitPrice]));
        const created = await tx.purchaseOrder.create({
          data: {
            organizationId: actor.organizationId,
            poNumber: parsed.data.poNumber,
            supplierId: quotation.supplierId,
            warehouseId: requisition.warehouseId,
            currencyCode: quotation.currencyCode,
            orderDate: new Date(),
            expectedDate: requisition.requiredDate,
            notes: requisition.notes,
            createdByUserId: actor.userId,
            items: { create: requisition.items.map((item) => ({ productId: item.productId, orderedQty: item.quantity, unitPrice: prices.get(item.id)!, taxRate: "0" })) },
          },
        });
        await tx.purchaseRequisition.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: requisition.id } }, data: { status: "CONVERTED", purchaseOrderId: created.id } });
        await tx.purchaseRequisitionHistory.create({ data: { organizationId: actor.organizationId, requisitionId: requisition.id, actorUserId: actor.userId, action: "GENERATE_PO", fromStatus: "APPROVED", toStatus: "CONVERTED" } });
        await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, actorName: actor.name, actorRole: actor.roleKeys.join(","), action: "GENERATE_PO_FROM_REQUISITION", resourceType: "PurchaseOrder", resourceId: created.id, status: "SUCCESS" } });
        return created;
      }, { isolationLevel: "ReadCommitted" });
      return Response.json({ purchaseOrder }, { status: 201 });
    }
    return Response.json({ error: "Unsupported action" }, { status: 400 });
  } catch (error) {
    return financeErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) return Response.json({ error: "Validation failed", details: parsed.error.flatten() }, { status: 400 });
    const actor = await requireVerifiedOrgMember(request.headers, parsed.data.organizationId);
    const permission = parsed.data.action === "APPROVE" || parsed.data.action === "REJECT" ? "PURCHASE_REQUISITION_APPROVE" : "PURCHASE_REQUISITION_WRITE";
    assertFinancePermission(actor, permission, { isMutation: true });
    const requisition = await getPrisma().$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PurchaseRequisition" WHERE "organizationId" = ${actor.organizationId} AND "id" = ${parsed.data.requisitionId} FOR UPDATE`;
      const current = await tx.purchaseRequisition.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: parsed.data.requisitionId } } });
      if (!current) throw new FinanceServiceError(404, "REQUISITION_NOT_FOUND", "Requisition not found.");
      const expected = parsed.data.action === "SUBMIT" ? "DRAFT" : "SUBMITTED";
      if (current.status !== expected) throw new FinanceServiceError(409, "INVALID_REQUISITION_TRANSITION", "Requisition status does not allow this action.");
      const next = parsed.data.action === "SUBMIT" ? "SUBMITTED" : parsed.data.action === "APPROVE" ? "APPROVED" : "REJECTED";
      const decided = next === "APPROVED" || next === "REJECTED";
      const updated = await tx.purchaseRequisition.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: current.id } }, data: { status: next, submittedAt: next === "SUBMITTED" ? new Date() : current.submittedAt, decidedByUserId: decided ? actor.userId : null, decidedAt: decided ? new Date() : null, decisionReason: parsed.data.reason ?? null } });
      await tx.purchaseRequisitionHistory.create({ data: { organizationId: actor.organizationId, requisitionId: current.id, actorUserId: actor.userId, action: parsed.data.action, fromStatus: current.status, toStatus: next, reason: parsed.data.reason ?? null } });
      await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, actorName: actor.name, actorRole: actor.roleKeys.join(","), action: `${parsed.data.action}_PURCHASE_REQUISITION`, resourceType: "PurchaseRequisition", resourceId: current.id, status: "SUCCESS", reason: parsed.data.reason ?? null } });
      return updated;
    }, { isolationLevel: "ReadCommitted" });
    return Response.json({ requisition });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
