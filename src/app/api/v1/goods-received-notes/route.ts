import { z } from "zod";
import {
  coreApiErrorResponse,
  parsePaginationParams,
  requireVerifiedOrgMember,
} from "@/server/modules/core/auth-session";
import { assertFinancePermission } from "@/server/modules/finance/auth";
import { getPrisma } from "@/server/shared/database/prisma";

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
        receivedQty: z.string().regex(/^\d+(?:\.\d{1,4})?$/),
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
        grnNumber: g.grnNumber,
        status: g.status,
        receivedDate: g.receivedDate.toISOString().slice(0, 10),
        supplier: g.supplier,
        warehouse: g.warehouse,
        purchaseOrder: g.purchaseOrder,
        itemCount: g.items.length,
        items: g.items.map((i) => ({
          id: i.id,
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

    const grn = await getPrisma().goodsReceivedNote.create({
      data: {
        organizationId: actor.organizationId,
        grnNumber: parsed.data.grnNumber,
        supplierId: parsed.data.supplierId,
        warehouseId: parsed.data.warehouseId,
        purchaseOrderId: parsed.data.purchaseOrderId ?? null,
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

    return Response.json({ goodsReceivedNote: grn }, { status: 201 });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
