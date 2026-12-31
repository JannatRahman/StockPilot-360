import { z } from "zod";
import { coreApiErrorResponse, parsePaginationParams, requireVerifiedOrgMember } from "@/server/modules/core/auth-session";
import { assertFinancePermission } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import {
  createPurchaseRequisition,
  decidePurchaseRequisition,
  getPurchaseRequisitionById,
  generatePurchaseOrderFromQuotation,
  listPurchaseRequisitions,
  recordSupplierQuotation,
  submitPurchaseRequisition,
  updatePurchaseRequisition,
} from "@/server/modules/procurement/purchase-requisition.service";
import { getPrisma } from "@/server/shared/database/prisma";

const itemSchema = z.object({
  productId: z.string().trim().min(1),
  quantity: z.string().trim().regex(/^\d+(?:\.\d{1,4})?$/),
  estimatedUnitPrice: z.string().trim().regex(/^\d+(?:\.\d{1,6})?$/).optional(),
});
const draftFields = z.object({
  title: z.string().trim().min(1),
  notes: z.string().trim().max(2000).nullable().optional(),
  warehouseId: z.string().trim().min(1),
  requiredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  items: z.array(itemSchema).min(1),
});
const createSchema = z.object({ organizationId: z.string().trim().min(1), action: z.literal("CREATE") }).and(draftFields);
const updateSchema = z.object({ organizationId: z.string().trim().min(1), action: z.literal("UPDATE"), requisitionId: z.string().trim().min(1) }).and(draftFields.partial());
const actionSchema = z.object({ organizationId: z.string().trim().min(1), action: z.enum(["SUBMIT", "APPROVE", "REJECT"]), requisitionId: z.string().trim().min(1), reason: z.string().trim().max(1000).optional() });
const quotationSchema = z.object({ organizationId: z.string().trim().min(1), action: z.literal("QUOTE"), requisitionId: z.string().trim().min(1), supplierId: z.string().trim().min(1), quotationNumber: z.string().trim().min(1).max(100), currencyCode: z.string().trim().regex(/^[A-Za-z]{3}$/), items: z.array(z.object({ requisitionItemId: z.string().trim().min(1), quantity: z.string().trim().regex(/^\d+(?:\.\d{1,4})?$/), unitPrice: z.string().trim().regex(/^\d+(?:\.\d{1,6})?$/) })).min(1) });
const purchaseOrderSchema = z.object({ organizationId: z.string().trim().min(1), action: z.literal("GENERATE_PO"), requisitionId: z.string().trim().min(1), quotationId: z.string().trim().min(1), poNumber: z.string().trim().min(1).max(100) });

function invalid(details: unknown) {
  return Response.json({ error: "Validation failed", code: "VALIDATION_ERROR", details }, { status: 400 });
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId")?.trim() ?? "";
    if (!organizationId) return invalid({ organizationId: ["An organizationId query parameter is required."] });
    const actor = await requireVerifiedOrgMember(request.headers, organizationId);
    const requisitionId = url.searchParams.get("requisitionId")?.trim();
    const prisma = getPrisma();
    if (requisitionId) {
      const data = await getPurchaseRequisitionById(prisma, actor, requisitionId);
      return Response.json({ data });
    }
    const pagination = parsePaginationParams(url);
    const result = await listPurchaseRequisitions(prisma, actor, {
      page: pagination.page,
      pageSize: pagination.pageSize,
      search: url.searchParams.get("search"),
      status: url.searchParams.get("status"),
      warehouseId: url.searchParams.get("warehouseId"),
    });
    return Response.json(result);
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("organizationId" in body) || typeof body.organizationId !== "string" || !("action" in body) || typeof body.action !== "string") return invalid({ body: ["organizationId and action are required."] });
    const organizationId = body.organizationId;
    const actor = await requireVerifiedOrgMember(request.headers, organizationId);
    const prisma = getPrisma();
    if (body.action === "CREATE") {
      const parsed = createSchema.safeParse(body);
      if (!parsed.success) return invalid(parsed.error.flatten());
      assertFinancePermission(actor, "PURCHASE_REQUISITION_WRITE", { isMutation: true });
      const data = await createPurchaseRequisition(prisma, actor, {
        title: parsed.data.title,
        notes: parsed.data.notes,
        warehouseId: parsed.data.warehouseId,
        requiredDate: parsed.data.requiredDate,
        items: parsed.data.items,
      });
      return Response.json({ data }, { status: 201 });
    }
    if (body.action === "UPDATE") {
      const parsed = updateSchema.safeParse(body);
      if (!parsed.success) return invalid(parsed.error.flatten());
      assertFinancePermission(actor, "PURCHASE_REQUISITION_WRITE", { isMutation: true });
      const data = await updatePurchaseRequisition(prisma, actor, parsed.data.requisitionId, {
        title: parsed.data.title,
        notes: parsed.data.notes,
        warehouseId: parsed.data.warehouseId,
        requiredDate: parsed.data.requiredDate,
        items: parsed.data.items,
      });
      return Response.json({ data });
    }
    if (body.action === "QUOTE") {
      const parsed = quotationSchema.safeParse(body);
      if (!parsed.success) return invalid(parsed.error.flatten());
      const data = await recordSupplierQuotation(prisma, actor, parsed.data);
      return Response.json({ data }, { status: 201 });
    }
    if (body.action === "GENERATE_PO") {
      const parsed = purchaseOrderSchema.safeParse(body);
      if (!parsed.success) return invalid(parsed.error.flatten());
      const data = await generatePurchaseOrderFromQuotation(prisma, actor, parsed.data.requisitionId, parsed.data.quotationId, parsed.data.poNumber);
      return Response.json({ data }, { status: 201 });
    }
    return Response.json({ error: "Unsupported action", code: "INVALID_ACTION" }, { status: 400 });
  } catch (error) {
    return financeErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.flatten());
    const actor = await requireVerifiedOrgMember(request.headers, parsed.data.organizationId);
    const prisma = getPrisma();
    if (parsed.data.action === "SUBMIT") {
      const data = await submitPurchaseRequisition(prisma, actor, parsed.data.requisitionId);
      return Response.json({ data });
    }
    const data = await decidePurchaseRequisition(prisma, actor, parsed.data.requisitionId, parsed.data.action, parsed.data.reason);
    return Response.json({ data });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
