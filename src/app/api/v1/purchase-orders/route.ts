import { z } from "zod";
import { PurchaseOrderStatus } from "@/generated/prisma/enums";
import {
  coreApiErrorResponse,
  parsePaginationParams,
  requireVerifiedOrgMember,
} from "@/server/modules/core/auth-session";
import { assertFinancePermission } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { transitionPurchaseOrder } from "@/server/modules/approvals/purchase-order.service";
import { getPrisma } from "@/server/shared/database/prisma";

const positiveQuantity = z
  .string()
  .regex(/^\d+(?:\.\d{1,4})?$/)
  .refine((value) => Number(value) > 0, "Quantity must be greater than zero.");

const createPoSchema = z.object({
  organizationId: z.string().trim().min(1),
  poNumber: z.string().trim().min(1).max(100),
  supplierId: z.string().trim().min(1),
  warehouseId: z.string().trim().min(1),
  currencyCode: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  orderDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expectedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1),
        orderedQty: positiveQuantity,
        unitPrice: z.string().regex(/^\d+(?:\.\d{1,6})?$/),
        taxRate: z.string().regex(/^\d+(?:\.\d{1,4})?$/).optional(),
      }),
    )
    .min(1),
});

const transitionPurchaseOrderSchema = z
  .object({
    organizationId: z.string().trim().min(1),
    purchaseOrderId: z.string().trim().min(1),
    action: z.enum([
      "SUBMIT_FOR_APPROVAL",
      "APPROVE",
      "REJECT",
      "SEND_TO_SUPPLIER",
      "CANCEL",
    ]),
    reason: z.string().trim().max(1000).optional().nullable(),
  })
  .superRefine((value, context) => {
    if (value.action === "REJECT" && !value.reason?.trim()) {
      context.addIssue({
        code: "custom",
        path: ["reason"],
        message: "A reason is required when rejecting a purchase order.",
      });
    }
  });

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId") ?? "";
    const actor = await requireVerifiedOrgMember(request.headers, organizationId);
    const { page, pageSize, skip } = parsePaginationParams(url);
    const status = url.searchParams.get("status") || undefined;
    const prisma = getPrisma();

    const parsedStatus = status && status in PurchaseOrderStatus
      ? (status as PurchaseOrderStatus)
      : undefined;
    const where = {
      organizationId: actor.organizationId,
      ...(parsedStatus ? { status: parsedStatus } : {}),
    };

    const total = await prisma.purchaseOrder.count({ where });
    const rows = await prisma.purchaseOrder.findMany({
      where,
      include: {
        supplier: { select: { id: true, code: true, name: true } },
        warehouse: { select: { id: true, code: true, name: true } },
        items: {
          include: { product: { select: { id: true, sku: true, name: true } } },
          orderBy: { id: "asc" },
        },
      },
      orderBy: [{ orderDate: "desc" }, { id: "asc" }],
      skip,
      take: pageSize,
    });

    return Response.json({
      items: rows.map((po) => ({
        id: po.id,
        poNumber: po.poNumber,
        status: po.status,
        currencyCode: po.currencyCode,
        orderDate: po.orderDate.toISOString().slice(0, 10),
        expectedDate: po.expectedDate?.toISOString().slice(0, 10) ?? null,
        supplier: po.supplier,
        warehouse: po.warehouse,
        itemCount: po.items.length,
        items: po.items.map((i) => ({
          id: i.id,
          productId: i.productId,
          productSku: i.product.sku,
          productName: i.product.name,
          orderedQty: i.orderedQty.toString(),
          receivedQty: i.receivedQty.toString(),
          unitPrice: i.unitPrice.toString(),
          taxRate: i.taxRate.toString(),
        })),
      })),
      total,
      page,
      pageSize,
    });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = createPoSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const actor = await requireVerifiedOrgMember(
      request.headers,
      parsed.data.organizationId,
    );
    assertFinancePermission(actor, "PURCHASE_ORDER_WRITE", { isMutation: true });

    const po = await getPrisma().$transaction(async (tx) => {
      const created = await tx.purchaseOrder.create({
        data: {
          organizationId: actor.organizationId,
          poNumber: parsed.data.poNumber,
          supplierId: parsed.data.supplierId,
          warehouseId: parsed.data.warehouseId,
          currencyCode: parsed.data.currencyCode,
          orderDate: new Date(`${parsed.data.orderDate}T00:00:00.000Z`),
          expectedDate: parsed.data.expectedDate
            ? new Date(`${parsed.data.expectedDate}T00:00:00.000Z`)
            : null,
          notes: parsed.data.notes ?? null,
          createdByUserId: actor.userId,
          items: {
            create: parsed.data.items.map((i) => ({
              productId: i.productId,
              orderedQty: i.orderedQty,
              unitPrice: i.unitPrice,
              taxRate: i.taxRate ?? "0",
            })),
          },
        },
        include: { items: true },
      });
      await tx.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.userId,
          actorName: actor.name,
          actorRole: actor.roleKeys.join(",") || "MEMBER",
          action: "CREATE_PURCHASE_ORDER",
          resourceType: "PurchaseOrder",
          resourceId: created.id,
          status: "SUCCESS",
          metadata: {
            poNumber: created.poNumber,
            toStatus: created.status,
            itemCount: created.items.length,
          },
        },
      });
      return created;
    });

    return Response.json({ purchaseOrder: po }, { status: 201 });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = transitionPurchaseOrderSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const actor = await requireVerifiedOrgMember(
      request.headers,
      parsed.data.organizationId,
    );
    const result = await transitionPurchaseOrder(
      getPrisma(),
      actor,
      parsed.data.purchaseOrderId,
      { action: parsed.data.action, reason: parsed.data.reason },
    );
    return Response.json({
      purchaseOrder: result.purchaseOrder,
      auditLog: result.auditLog,
    });
  } catch (error) {
    return financeErrorResponse(error);
  }
}
