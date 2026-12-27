import { z } from "zod";
import {
  coreApiErrorResponse,
  parsePaginationParams,
  requireVerifiedOrgMember,
} from "@/server/modules/core/auth-session";
import { assertFinancePermission } from "@/server/modules/finance/auth";
import { getPrisma } from "@/server/shared/database/prisma";

const createPoSchema = z.object({
  organizationId: z.string().min(1),
  poNumber: z.string().trim().min(1).max(100),
  supplierId: z.string().min(1),
  warehouseId: z.string().min(1),
  currencyCode: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  orderDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expectedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        orderedQty: z.string().regex(/^\d+(?:\.\d{1,4})?$/),
        unitPrice: z.string().regex(/^\d+(?:\.\d{1,6})?$/),
        taxRate: z.string().regex(/^\d+(?:\.\d{1,4})?$/).optional(),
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
    const status = url.searchParams.get("status") || undefined;
    const prisma = getPrisma();

    const where = {
      organizationId: actor.organizationId,
      ...(status &&
      ["DRAFT", "SUBMITTED", "APPROVED", "PARTIALLY_RECEIVED", "RECEIVED", "CANCELLED"].includes(status)
        ? {
            status: status as
              | "DRAFT"
              | "SUBMITTED"
              | "APPROVED"
              | "PARTIALLY_RECEIVED"
              | "RECEIVED"
              | "CANCELLED",
          }
        : {}),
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
    assertFinancePermission(actor, "SUPPLIER_INVOICE_WRITE", { isMutation: true });

    const po = await getPrisma().purchaseOrder.create({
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

    return Response.json({ purchaseOrder: po }, { status: 201 });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
