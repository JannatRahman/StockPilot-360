import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse, FinanceServiceError } from "@/server/modules/finance/errors";
import { compareDecimalStrings } from "@/server/modules/finance/decimal";
import { createAndPostStockAdjustment } from "@/server/modules/finance/inventory-costing.service";
import { calculateStockCountVariance } from "@/server/modules/inventory/stock-count.math";
import { getPrisma } from "@/server/shared/database/prisma";

const qty = z.string().regex(/^\d+(?:\.\d{1,4})?$/).refine((value) => Number(value) >= 0);
const createSchema = z.object({ organizationId: z.string().min(1), warehouseId: z.string().min(1), productIds: z.array(z.string().min(1)).min(1), counts: z.record(z.string(), qty), reason: z.string().trim().max(1000).optional() }).refine((value) => new Set(value.productIds).size === value.productIds.length, "Duplicate products are not allowed.");
const actionSchema = z.object({ organizationId: z.string().min(1), countId: z.string().min(1), action: z.enum(["SUBMIT", "APPROVE", "REJECT", "APPLY"]), reason: z.string().trim().max(1000).optional() }).superRefine((value, ctx) => { if (value.action === "REJECT" && !value.reason?.trim()) ctx.addIssue({ code: "custom", path: ["reason"], message: "A rejection reason is required." }); });
const requirePermission = (actor: { permissions: ReadonlySet<string>; isReadOnly: boolean }, permission: string) => { if (actor.isReadOnly || !actor.permissions.has(permission)) throw new FinanceServiceError(403, "FORBIDDEN", `Missing required permission: ${permission}.`); };
const today = () => new Date().toISOString().slice(0, 10);

export async function GET(request: Request) {
  try {
    const url = new URL(request.url); const orgId = url.searchParams.get("organizationId") ?? "";
    const actor = await resolveFinanceActor(request.headers, orgId);
    if (!["STOCK_COUNT_WRITE", "STOCK_COUNT_APPROVE", "STOCK_COUNT_APPLY"].some((key) => actor.permissions.has(key))) requirePermission(actor, "STOCK_COUNT_WRITE");
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1)); const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get("pageSize") ?? 25)));
    const where = { organizationId: actor.organizationId, ...(url.searchParams.get("warehouseId") ? { warehouseId: url.searchParams.get("warehouseId")! } : {}) };
    const prisma = getPrisma();
    const [items, total] = await Promise.all([prisma.stockCount.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize, include: { warehouse: true, items: { include: { product: true } }, history: { orderBy: { createdAt: "asc" } } } }), prisma.stockCount.count({ where })]);
    return Response.json({ items, total, page, pageSize });
  } catch (error) { return financeErrorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const initial = z.object({ organizationId: z.string().min(1), action: z.string().optional() }).safeParse(body);
    if (!initial.success) return Response.json({ error: "Validation failed" }, { status: 400 });
    const actor = await resolveFinanceActor(request.headers, initial.data.organizationId); const prisma = getPrisma();
    if (initial.data.action) {
      const parsed = actionSchema.safeParse(body); if (!parsed.success) return Response.json({ error: "Validation failed", details: parsed.error.flatten() }, { status: 400 });
      const action = parsed.data.action; requirePermission(actor, action === "SUBMIT" ? "STOCK_COUNT_WRITE" : action === "APPROVE" || action === "REJECT" ? "STOCK_COUNT_APPROVE" : "STOCK_COUNT_APPLY");
      const result = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "StockCount" WHERE "organizationId" = ${actor.organizationId} AND "id" = ${parsed.data.countId} FOR UPDATE`;
        const count = await tx.stockCount.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: parsed.data.countId } }, include: { items: true } });
        if (!count) throw new FinanceServiceError(404, "STOCK_COUNT_NOT_FOUND", "Stock count not found.");
        const target = action === "SUBMIT" ? "SUBMITTED" : action === "APPROVE" ? "APPROVED" : action === "REJECT" ? "REJECTED" : "APPLIED";
        if (action === "SUBMIT") {
          if (count.status !== "DRAFT" || count.items.some((item) => item.countedQuantity === null)) throw new FinanceServiceError(409, "COUNT_INCOMPLETE", "Only complete draft counts can be submitted.");
          for (const item of count.items) await tx.stockCountItem.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: item.id } }, data: { variance: calculateStockCountVariance(item.countedQuantity!.toString(), item.systemQuantity.toString()) } });
        } else if (action === "APPROVE" || action === "REJECT") {
          if (count.status !== "SUBMITTED") throw new FinanceServiceError(409, "INVALID_COUNT_STATUS", "Only submitted counts can be decided.");
          if (action === "APPROVE" && count.createdByUserId === actor.userId) throw new FinanceServiceError(403, "SELF_APPROVAL_FORBIDDEN", "The count creator cannot approve their own count.");
        } else {
          if (count.status !== "APPROVED") throw new FinanceServiceError(409, "COUNT_NOT_APPROVED", "Only approved counts can be applied.");
          for (const item of [...count.items].sort((a, b) => a.productId.localeCompare(b.productId))) {
            await tx.$executeRaw`INSERT INTO "InventoryBalance" ("organizationId", "productId", "warehouseId", "quantity", "updatedAt") VALUES (${actor.organizationId}, ${item.productId}, ${count.warehouseId}, 0, NOW()) ON CONFLICT ("organizationId", "productId", "warehouseId") DO NOTHING`;
            await tx.$queryRaw`SELECT "organizationId" FROM "InventoryBalance" WHERE "organizationId" = ${actor.organizationId} AND "warehouseId" = ${count.warehouseId} AND "productId" = ${item.productId} FOR UPDATE`;
            const current = await tx.inventoryBalance.findUnique({ where: { organizationId_productId_warehouseId: { organizationId: actor.organizationId, productId: item.productId, warehouseId: count.warehouseId } } });
            if (compareDecimalStrings(current?.quantity.toString() ?? "0", item.systemQuantity.toString(), 4) !== 0) throw new FinanceServiceError(409, "STALE_COUNT", "Inventory changed after this count began. Recount before applying adjustments.");
          }
          for (const item of [...count.items].sort((a, b) => a.productId.localeCompare(b.productId))) {
            const variance = item.variance?.toString() ?? "0"; if (compareDecimalStrings(variance, "0", 4) === 0) continue;
            const positive = compareDecimalStrings(variance, "0", 4) > 0;
            const layer = positive ? await tx.inventoryCostLayer.findFirst({ where: { organizationId: actor.organizationId, warehouseId: count.warehouseId, productId: item.productId, remainingQty: { gt: 0 } }, orderBy: [{ receivedAt: "desc" }, { id: "desc" }] }) : null;
            const costingActor = { ...actor, permissions: new Set([...actor.permissions, "INVENTORY_COST_WRITE"]) };
            const posted = await createAndPostStockAdjustment(prisma, costingActor, { adjustmentNumber: `CNT-${count.countNumber}-${item.productId.slice(-10)}`, warehouseId: count.warehouseId, productId: item.productId, type: positive ? "INCREASE" : "DECREASE", quantityDelta: positive ? variance : `-${variance.replace(/^-/, "")}`, unitCost: layer?.effectiveUnitCost.toString() ?? undefined, currencyCode: layer?.currencyCode ?? undefined, reason: `Approved stock count ${count.countNumber}${item.reason ? `: ${item.reason}` : ""}`, adjustmentDate: today(), idempotencyKey: `STOCK-COUNT:${count.id}:${item.id}` }, tx);
            await tx.stockCountItem.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: item.id } }, data: { adjustmentId: posted.adjustment.id } });
          }
        }
        const now = new Date();
        await tx.stockCount.update({ where: { organizationId_id: { organizationId: actor.organizationId, id: count.id } }, data: action === "SUBMIT" ? { status: target, submittedByUserId: actor.userId, submittedAt: now } : action === "APPROVE" || action === "REJECT" ? { status: target, decidedByUserId: actor.userId, decidedAt: now, decisionReason: parsed.data.reason ?? null } : { status: target, appliedAt: now } });
        await tx.stockCountHistory.create({ data: { organizationId: actor.organizationId, stockCountId: count.id, actorUserId: actor.userId, action, fromStatus: count.status, toStatus: target, reason: parsed.data.reason ?? null } });
        await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, actorName: actor.name, actorRole: actor.roleKeys.join(",") || "MEMBER", action: `${action}_STOCK_COUNT`, resourceType: "StockCount", resourceId: count.id, status: "SUCCESS", reason: parsed.data.reason ?? null } });
        return { id: count.id, status: target };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
      return Response.json({ data: result });
    }
    const parsed = createSchema.safeParse(body); if (!parsed.success) return Response.json({ error: "Validation failed", details: parsed.error.flatten() }, { status: 400 });
    requirePermission(actor, "STOCK_COUNT_WRITE");
    const created = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${actor.organizationId} FOR UPDATE`;
      const warehouse = await tx.warehouse.findUnique({ where: { organizationId_id: { organizationId: actor.organizationId, id: parsed.data.warehouseId } } });
      if (!warehouse) throw new FinanceServiceError(404, "WAREHOUSE_NOT_FOUND", "Warehouse not found.");
      const products = await tx.product.findMany({ where: { organizationId: actor.organizationId, id: { in: parsed.data.productIds }, status: "ACTIVE" }, select: { id: true } });
      if (products.length !== parsed.data.productIds.length) throw new FinanceServiceError(400, "INVALID_PRODUCTS", "All products must be active and belong to this organization.");
      const balances = await tx.inventoryBalance.findMany({ where: { organizationId: actor.organizationId, warehouseId: warehouse.id, productId: { in: parsed.data.productIds } } });
      const number = await tx.stockCount.count({ where: { organizationId: actor.organizationId } });
      const count = await tx.stockCount.create({ data: { organizationId: actor.organizationId, warehouseId: warehouse.id, countNumber: `SC-${String(number + 1).padStart(6, "0")}`, reason: parsed.data.reason ?? null, createdByUserId: actor.userId, items: { create: parsed.data.productIds.map((productId) => ({ organizationId: actor.organizationId, productId, systemQuantity: balances.find((balance) => balance.productId === productId)?.quantity ?? "0", countedQuantity: parsed.data.counts[productId] ?? null, ...(parsed.data.counts[productId] !== undefined ? { variance: calculateStockCountVariance(parsed.data.counts[productId], balances.find((balance) => balance.productId === productId)?.quantity.toString() ?? "0") } : {}) })) } } });
      await tx.stockCountHistory.create({ data: { organizationId: actor.organizationId, stockCountId: count.id, actorUserId: actor.userId, action: "CREATE", toStatus: "DRAFT" } });
      await tx.auditLog.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, actorName: actor.name, actorRole: actor.roleKeys.join(",") || "MEMBER", action: "CREATE_STOCK_COUNT", resourceType: "StockCount", resourceId: count.id, status: "SUCCESS" } });
      return count;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    return Response.json({ data: created }, { status: 201 });
  } catch (error) { return financeErrorResponse(error); }
}
