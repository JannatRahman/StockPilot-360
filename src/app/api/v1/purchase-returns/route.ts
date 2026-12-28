import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { PurchaseReturnStatus } from "@/generated/prisma/enums";
import { coreApiErrorResponse, parsePaginationParams, requireVerifiedOrgMember } from "@/server/modules/core/auth-session";
import { assertFinancePermission } from "@/server/modules/finance/auth";
import { addDecimalStrings, compareDecimalStrings, divideDecimalStringsHalfUp, subtractDecimalStrings } from "@/server/modules/finance/decimal";
import { FinanceServiceError, financeErrorResponse } from "@/server/modules/finance/errors";
import { createAndPostStockAdjustment } from "@/server/modules/finance/inventory-costing.service";
import { getPrisma } from "@/server/shared/database/prisma";

const positiveQty = z.string().regex(/^\d+(?:\.\d{1,4})?$/).refine((value) => Number(value) > 0);
const createSchema = z.object({
  organizationId: z.string().trim().min(1), grnId: z.string().trim().min(1), reason: z.string().trim().min(1).max(1000), notes: z.string().trim().max(2000).nullable().optional(),
  items: z.array(z.object({ grnItemId: z.string().trim().min(1), returnQty: positiveQty, reason: z.string().trim().min(1).max(1000) })).min(1),
}).superRefine((value, context) => {
  if (new Set(value.items.map((item) => item.grnItemId)).size !== value.items.length) context.addIssue({ code: "custom", path: ["items"], message: "A GRN item may appear only once per return." });
});
const inspectSchema = z.object({ action: z.literal("INSPECT"), organizationId: z.string().trim().min(1), returnId: z.string().trim().min(1), items: z.array(z.object({ returnItemId: z.string().trim().min(1), disposition: z.enum(["RESTOCK", "QUARANTINE", "DAMAGED"]), quantity: positiveQty, reason: z.string().trim().min(1).max(1000) })).min(1) }).superRefine((value, context) => {
  if (new Set(value.items.map((item) => item.returnItemId)).size !== value.items.length) context.addIssue({ code: "custom", path: ["items"], message: "A return item may be inspected once per operation." });
});
const transitionSchema = z.object({ organizationId: z.string().trim().min(1), returnId: z.string().trim().min(1), action: z.enum(["SUBMIT", "APPROVE", "REJECT"]), reason: z.string().trim().max(1000).nullable().optional() }).superRefine((value, context) => {
  if (value.action === "REJECT" && !value.reason?.trim()) context.addIssue({ code: "custom", path: ["reason"], message: "A rejection reason is required." });
});
const todayUtc = () => new Date().toISOString().slice(0, 10);
const actorRole = (actor: { roleKeys: readonly string[] }) => actor.roleKeys.join(",") || "MEMBER";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const actor = await requireVerifiedOrgMember(request.headers, url.searchParams.get("organizationId") ?? "");
    if (!["PURCHASE_RETURN_WRITE", "PURCHASE_RETURN_APPROVE", "PURCHASE_RETURN_INSPECT"].some((permission) => actor.permissions.has(permission))) assertFinancePermission(actor, "PURCHASE_RETURN_WRITE");
    const { page, pageSize, skip } = parsePaginationParams(url);
    const rawStatus = url.searchParams.get("status");
    const where = { organizationId: actor.organizationId, ...(rawStatus && rawStatus in PurchaseReturnStatus ? { status: rawStatus as PurchaseReturnStatus } : {}) };
    const prisma = getPrisma();
    const [items, total] = await Promise.all([
      prisma.purchaseReturn.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip, take: pageSize, include: {
        supplier: { select: { id: true, code: true, name: true } }, warehouse: { select: { id: true, code: true, name: true } },
        grn: { select: { id: true, grnNumber: true, receivedDate: true, purchaseOrder: { select: { id: true, poNumber: true } } } },
        items: { include: { product: { select: { id: true, sku: true, name: true } }, inspections: { orderBy: { inspectedAt: "asc" } } } },
        history: { orderBy: { createdAt: "asc" } },
      } }),
      prisma.purchaseReturn.count({ where }),
    ]);
    return Response.json({ items, total, page, pageSize });
  } catch (error) { return coreApiErrorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const base = z.object({ action: z.string().optional(), organizationId: z.string().trim().min(1) }).safeParse(body);
    if (!base.success) return Response.json({ error: "Validation failed", details: base.error.flatten() }, { status: 400 });
    const actor = await requireVerifiedOrgMember(request.headers, base.data.organizationId);
    const prisma = getPrisma();

    if (base.data.action === "INSPECT") {
      const parsed = inspectSchema.safeParse(body);
      if (!parsed.success) return Response.json({ error: "Validation failed", details: parsed.error.flatten() }, { status: 400 });
      assertFinancePermission(actor, "PURCHASE_RETURN_INSPECT", { isMutation: true });
      const result = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "PurchaseReturn" WHERE "organizationId" = ${actor.organizationId} AND "id" = ${parsed.data.returnId} FOR UPDATE`;
        const record = await tx.purchaseReturn.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: parsed.data.returnId } }, include: { items: { include: { inspections: true } } } });
        if (!record) throw new FinanceServiceError(404, "PURCHASE_RETURN_NOT_FOUND", "Purchase return not found.");
        if (record.status !== "APPROVED") throw new FinanceServiceError(409, "RETURN_NOT_INSPECTABLE", "Only approved returns can be inspected.");
        const inspectedInputs = [...parsed.data.items].sort((left, right) => {
          const leftProductId = record.items.find((item) => item.id === left.returnItemId)?.productId ?? "";
          const rightProductId = record.items.find((item) => item.id === right.returnItemId)?.productId ?? "";
          return leftProductId.localeCompare(rightProductId) || left.returnItemId.localeCompare(right.returnItemId);
        });
        for (const input of inspectedInputs) {
          const item = record.items.find((candidate) => candidate.id === input.returnItemId);
          if (!item) throw new FinanceServiceError(404, "RETURN_ITEM_NOT_FOUND", "Return item not found in this organization.");
          const inspected = item.inspections.reduce((sum, entry) => addDecimalStrings(sum, entry.quantity.toString(), 4), "0.0000");
          if (compareDecimalStrings(input.quantity, subtractDecimalStrings(item.requestedQty.toString(), inspected, 4), 4) > 0) throw new FinanceServiceError(422, "INSPECTION_QUANTITY_EXCEEDED", "Inspection quantity exceeds the uninspected approved return quantity.");
        }
        for (const input of inspectedInputs) {
          const item = record.items.find((candidate) => candidate.id === input.returnItemId)!;
          const inspection = await tx.purchaseReturnInspection.create({ data: { organizationId: actor.organizationId, returnItemId: item.id, disposition: input.disposition, quantity: input.quantity, reason: input.reason, inspectorUserId: actor.userId } });
          if (input.disposition === "RESTOCK") {
            // Inspection permission is verified above; delegate only this operation to the existing costing service.
            const costingActor = { ...actor, permissions: new Set([...actor.permissions, "INVENTORY_COST_WRITE"]) };
            const posted = await createAndPostStockAdjustment(prisma, costingActor, {
              adjustmentNumber: `RST-${record.returnNumber}-${inspection.id.slice(-12)}`, warehouseId: record.warehouseId, productId: item.productId,
              type: "INCREASE", quantityDelta: input.quantity, unitCost: item.approvedCost ? divideDecimalStringsHalfUp(item.approvedCost.toString(), item.requestedQty.toString(), 4, 4, 6) : item.unitCost.toString(), currencyCode: item.currencyCode,
              reason: `Purchase return ${record.returnNumber} RESTOCK: ${input.reason}`, adjustmentDate: todayUtc(), idempotencyKey: `PURCHASE-RETURN-RESTOCK:${inspection.id}`,
            }, tx);
            if (!posted.idempotentReplay) await tx.purchaseReturnInspection.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: inspection.id } }, data: { stockAdjustmentId: posted.adjustment.id } });
          }
          await tx.purchaseReturnHistory.create({ data: { organizationId: actor.organizationId, returnId: record.id, actorUserId: actor.userId, action: `INSPECT_${input.disposition}`, fromStatus: "APPROVED", toStatus: "APPROVED", reason: input.reason } });
          await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, actorName: actor.name, actorRole: actorRole(actor), action: `INSPECT_PURCHASE_RETURN_${input.disposition}`, resourceType: "PurchaseReturnItem", resourceId: item.id, status: "SUCCESS", reason: input.reason, metadata: { quantity: input.quantity, inspectionId: inspection.id } } });
        }
        const refreshed = await tx.purchaseReturnItem.findMany({ where: { organizationId: actor.organizationId, returnId: record.id }, include: { inspections: true } });
        const complete = refreshed.every((item) => compareDecimalStrings(item.inspections.reduce((sum, entry) => addDecimalStrings(sum, entry.quantity.toString(), 4), "0.0000"), item.requestedQty.toString(), 4) === 0);
        if (complete) {
          await tx.purchaseReturn.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: record.id } }, data: { status: "COMPLETED", completedAt: new Date() } });
          await tx.purchaseReturnHistory.create({ data: { organizationId: actor.organizationId, returnId: record.id, actorUserId: actor.userId, action: "COMPLETE_INSPECTION", fromStatus: "APPROVED", toStatus: "COMPLETED" } });
        }
        return { returnId: record.id, status: complete ? "COMPLETED" : "APPROVED" };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
      return Response.json({ purchaseReturn: result });
    }

    const parsed = createSchema.safeParse(body);
    if (!parsed.success) return Response.json({ error: "Validation failed", details: parsed.error.flatten() }, { status: 400 });
    assertFinancePermission(actor, "PURCHASE_RETURN_WRITE", { isMutation: true });
    const purchaseReturn = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${actor.organizationId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "GoodsReceivedNote" WHERE "organizationId" = ${actor.organizationId} AND "id" = ${parsed.data.grnId} FOR UPDATE`;
      const grn = await tx.goodsReceivedNote.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: parsed.data.grnId } }, include: { items: true } });
      if (!grn || grn.status !== "POSTED") throw new FinanceServiceError(404, "POSTED_GRN_NOT_FOUND", "Posted goods receipt not found in this organization.");
      const grnItems = new Map(grn.items.map((item) => [item.id, item]));
      if (parsed.data.items.some((item) => !grnItems.has(item.grnItemId))) throw new FinanceServiceError(400, "INVALID_GRN_ITEM", "Every return item must belong to the selected posted goods receipt.");
      const previous = await tx.purchaseReturnItem.findMany({ where: { organizationId: actor.organizationId, grnItemId: { in: parsed.data.items.map((item) => item.grnItemId) }, purchaseReturn: { status: { not: "REJECTED" } } } });
      for (const input of parsed.data.items) {
        const received = grnItems.get(input.grnItemId)!;
        const reserved = previous.filter((item) => item.grnItemId === received.id).reduce((sum, item) => addDecimalStrings(sum, item.requestedQty.toString(), 4), "0.0000");
        const remaining = subtractDecimalStrings(received.receivedQty.toString(), reserved, 4);
        if (compareDecimalStrings(input.returnQty, remaining, 4) > 0) throw new FinanceServiceError(422, "RETURN_QUANTITY_EXCEEDED", `Return quantity exceeds the remaining received quantity ${remaining}.`);
      }
      const count = await tx.purchaseReturn.count({ where: { organizationId: actor.organizationId } });
      const created = await tx.purchaseReturn.create({ data: {
        organizationId: actor.organizationId, returnNumber: `PRT-${String(count + 1).padStart(6, "0")}`, grnId: grn.id, purchaseOrderId: grn.purchaseOrderId,
        supplierId: grn.supplierId, warehouseId: grn.warehouseId, requestedByUserId: actor.userId, reason: parsed.data.reason, notes: parsed.data.notes ?? null,
        items: { create: parsed.data.items.map((input) => { const item = grnItems.get(input.grnItemId)!; return { organizationId: actor.organizationId, grnItemId: item.id, productId: item.productId, requestedQty: input.returnQty, unitCost: item.estimatedUnitCost, currencyCode: item.currencyCode, reason: input.reason }; }) },
      } });
      await tx.purchaseReturnHistory.create({ data: { organizationId: actor.organizationId, returnId: created.id, actorUserId: actor.userId, action: "CREATE", toStatus: "DRAFT" } });
      await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, actorName: actor.name, actorRole: actorRole(actor), action: "CREATE_PURCHASE_RETURN", resourceType: "PurchaseReturn", resourceId: created.id, status: "SUCCESS" } });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    return Response.json({ purchaseReturn }, { status: 201 });
  } catch (error) { return financeErrorResponse(error); }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = transitionSchema.safeParse(body);
    if (!parsed.success) return Response.json({ error: "Validation failed", details: parsed.error.flatten() }, { status: 400 });
    const actor = await requireVerifiedOrgMember(request.headers, parsed.data.organizationId);
    const permission = parsed.data.action === "APPROVE" || parsed.data.action === "REJECT" ? "PURCHASE_RETURN_APPROVE" : "PURCHASE_RETURN_WRITE";
    assertFinancePermission(actor, permission, { isMutation: true });
    const prisma = getPrisma();
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PurchaseReturn" WHERE "organizationId" = ${actor.organizationId} AND "id" = ${parsed.data.returnId} FOR UPDATE`;
      const current = await tx.purchaseReturn.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: parsed.data.returnId } }, include: { items: true } });
      if (!current) throw new FinanceServiceError(404, "PURCHASE_RETURN_NOT_FOUND", "Purchase return not found.");
      const expected = parsed.data.action === "SUBMIT" ? "DRAFT" : "SUBMITTED";
      if (current.status !== expected) throw new FinanceServiceError(409, "INVALID_PURCHASE_RETURN_TRANSITION", "Purchase return status does not allow this action.");
      const next = parsed.data.action === "SUBMIT" ? "SUBMITTED" : parsed.data.action === "APPROVE" ? "APPROVED" : "REJECTED";
      if (next === "APPROVED") {
        const costingActor = { ...actor, permissions: new Set([...actor.permissions, "INVENTORY_COST_WRITE"]) };
        for (const item of [...current.items].sort((left, right) => left.productId.localeCompare(right.productId) || left.id.localeCompare(right.id))) {
          const adjustment = await createAndPostStockAdjustment(prisma, costingActor, {
          adjustmentNumber: `RET-${current.returnNumber}-${item.id.slice(-12)}`, warehouseId: current.warehouseId, productId: item.productId,
          type: "DECREASE", quantityDelta: `-${item.requestedQty.toString()}`, reason: `Approved purchase return ${current.returnNumber}: ${item.reason}`,
          adjustmentDate: todayUtc(), idempotencyKey: `PURCHASE-RETURN-OUT:${item.id}`,
          }, tx);
          if (!adjustment.idempotentReplay) await tx.purchaseReturnItem.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: item.id } }, data: { approvedCost: subtractDecimalStrings("0", adjustment.totalCostDelta ?? "0", 4) } });
        }
      }
      const decided = next === "APPROVED" || next === "REJECTED";
      const updated = await tx.purchaseReturn.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: current.id } }, data: { status: next, submittedAt: next === "SUBMITTED" ? new Date() : current.submittedAt, decidedByUserId: decided ? actor.userId : null, decidedAt: decided ? new Date() : null, decisionReason: parsed.data.reason ?? null } });
      await tx.purchaseReturnHistory.create({ data: { organizationId: actor.organizationId, returnId: current.id, actorUserId: actor.userId, action: parsed.data.action, fromStatus: current.status, toStatus: next, reason: parsed.data.reason ?? null } });
      await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, actorName: actor.name, actorRole: actorRole(actor), action: `${parsed.data.action}_PURCHASE_RETURN`, resourceType: "PurchaseReturn", resourceId: current.id, status: "SUCCESS", reason: parsed.data.reason ?? null } });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    return Response.json({ purchaseReturn: result });
  } catch (error) { return financeErrorResponse(error); }
}
