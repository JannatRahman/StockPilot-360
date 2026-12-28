import { z } from "zod";
import { PurchaseOrderStatus } from "@/generated/prisma/enums";
import {
  coreApiErrorResponse,
  parsePaginationParams,
  requireVerifiedOrgMember,
} from "@/server/modules/core/auth-session";
import { assertFinancePermission } from "@/server/modules/finance/auth";
import {
  addDecimalStrings,
  compareDecimalStrings,
  subtractDecimalStrings,
} from "@/server/modules/finance/decimal";
import { FinanceServiceError } from "@/server/modules/finance/errors";
import { getPrisma } from "@/server/shared/database/prisma";

const RECEIVING_PO_STATUSES = new Set<PurchaseOrderStatus>([
  PurchaseOrderStatus.APPROVED,
  PurchaseOrderStatus.SENT_TO_SUPPLIER,
  PurchaseOrderStatus.PARTIALLY_RECEIVED,
]);

const positiveQuantity = z
  .string()
  .regex(/^\d+(?:\.\d{1,4})?$/)
  .refine((value) => Number(value) > 0, "Quantity must be greater than zero.");

const createGrnSchema = z.object({
  organizationId: z.string().min(1),
  grnNumber: z.string().trim().min(1).max(100),
  supplierId: z.string().min(1),
  warehouseId: z.string().min(1),
  purchaseOrderId: z.string().min(1).optional().nullable(),
  receivedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(1000).optional().nullable(),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        poItemId: z.string().min(1).optional().nullable(),
        receivedQty: positiveQuantity,
        estimatedUnitCost: z.string().regex(/^\d+(?:\.\d{1,6})?$/),
        currencyCode: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
      }),
    )
    .min(1),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId") ?? "";
    const actor = await requireVerifiedOrgMember(request.headers, organizationId);
    const { page, pageSize, skip } = parsePaginationParams(url);
    const prisma = getPrisma();

    const where = { organizationId: actor.organizationId };
    const total = await prisma.goodsReceivedNote.count({ where });
    const rows = await prisma.goodsReceivedNote.findMany({
      where,
      include: {
        supplier: { select: { id: true, code: true, name: true } },
        warehouse: { select: { id: true, code: true, name: true } },
        purchaseOrder: { select: { id: true, poNumber: true } },
        items: {
          include: { product: { select: { id: true, sku: true, name: true } } },
          orderBy: { id: "asc" },
        },
      },
      orderBy: [{ receivedDate: "desc" }, { id: "asc" }],
      skip,
      take: pageSize,
    });

    return Response.json({
      items: rows.map((g) => ({
        id: g.id,
        supplierId: g.supplierId,
        warehouseId: g.warehouseId,
        grnNumber: g.grnNumber,
        status: g.status,
        receivedDate: g.receivedDate.toISOString().slice(0, 10),
        supplier: g.supplier,
        warehouse: g.warehouse,
        purchaseOrder: g.purchaseOrder,
        itemCount: g.items.length,
        items: g.items.map((i) => ({
          id: i.id,
          productId: i.productId,
          productSku: i.product.sku,
          productName: i.product.name,
          receivedQty: i.receivedQty.toString(),
          invoicedQty: i.invoicedQty.toString(),
          estimatedUnitCost: i.estimatedUnitCost.toString(),
          currencyCode: i.currencyCode,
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
    const parsed = createGrnSchema.safeParse(body);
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
    assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true });

    const grn = await getPrisma().$transaction(async (tx) => {
      const purchaseOrderId = parsed.data.purchaseOrderId ?? null;
      if (purchaseOrderId) {
        const purchaseOrder = await tx.purchaseOrder.findUnique({
          where: {
            organizationId_id: { organizationId: actor.organizationId, id: purchaseOrderId },
          },
          include: {
            items: {
              select: { id: true, productId: true, orderedQty: true, receivedQty: true },
            },
          },
        });
        if (!purchaseOrder) {
          throw new FinanceServiceError(
            404,
            "PURCHASE_ORDER_NOT_FOUND",
            "Linked purchase order not found in this organization.",
          );
        }
        if (
          purchaseOrder.supplierId !== parsed.data.supplierId ||
          purchaseOrder.warehouseId !== parsed.data.warehouseId
        ) {
          throw new FinanceServiceError(
            422,
            "GRN_PURCHASE_ORDER_MISMATCH",
            "The linked purchase order must match the GRN supplier and warehouse.",
          );
        }
        if (!RECEIVING_PO_STATUSES.has(purchaseOrder.status)) {
          throw new FinanceServiceError(
            422,
            "PURCHASE_ORDER_NOT_RECEIVABLE",
            `The linked purchase order cannot receive goods while its status is ${purchaseOrder.status}.`,
          );
        }

        const poItemById = new Map(purchaseOrder.items.map((item) => [item.id, item]));
        const receivedByPoItemId = new Map<string, string>();
        for (const item of parsed.data.items) {
          if (!item.poItemId) {
            throw new FinanceServiceError(
              422,
              "PO_ITEM_REQUIRED",
              "Every item on a purchase-order-linked GRN must reference a purchase-order item.",
            );
          }
          const poItem = poItemById.get(item.poItemId);
          if (!poItem || poItem.productId !== item.productId) {
            throw new FinanceServiceError(
              422,
              "PO_ITEM_LINK_MISMATCH",
              "Every GRN item must reference a matching product item on its linked purchase order.",
            );
          }
          receivedByPoItemId.set(
            item.poItemId,
            addDecimalStrings(receivedByPoItemId.get(item.poItemId) ?? "0.0000", item.receivedQty, 4),
          );
        }

        for (const [poItemId, receiptQty] of receivedByPoItemId) {
          const poItem = poItemById.get(poItemId)!;
          const outstandingQty = subtractDecimalStrings(
            poItem.orderedQty.toString(),
            poItem.receivedQty.toString(),
            4,
          );
          if (compareDecimalStrings(receiptQty, outstandingQty, 4) > 0) {
            throw new FinanceServiceError(
              422,
              "PO_RECEIPT_EXCEEDS_OUTSTANDING",
              `GRN quantity ${receiptQty} exceeds the outstanding quantity ${outstandingQty} for purchase-order item ${poItemId}.`,
            );
          }
        }
      } else if (parsed.data.items.some((item) => item.poItemId)) {
        throw new FinanceServiceError(
          422,
          "PO_ITEM_WITHOUT_PURCHASE_ORDER",
          "A GRN item cannot reference a purchase-order item unless the GRN is linked to that purchase order.",
        );
      }

      return tx.goodsReceivedNote.create({
        data: {
          organizationId: actor.organizationId,
          grnNumber: parsed.data.grnNumber,
          supplierId: parsed.data.supplierId,
          warehouseId: parsed.data.warehouseId,
          purchaseOrderId,
          receivedDate: new Date(`${parsed.data.receivedDate}T00:00:00.000Z`),
          receivedByUserId: actor.userId,
          notes: parsed.data.notes ?? null,
          idempotencyKey: parsed.data.idempotencyKey ?? null,
          items: {
            create: parsed.data.items.map((i) => ({
              productId: i.productId,
              poItemId: i.poItemId ?? null,
              receivedQty: i.receivedQty,
              estimatedUnitCost: i.estimatedUnitCost,
              currencyCode: i.currencyCode,
            })),
          },
        },
        include: { items: true },
      });
    });

    return Response.json({ goodsReceivedNote: grn }, { status: 201 });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
