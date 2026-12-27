import { z } from "zod";
import {
  coreApiErrorResponse,
  parsePaginationParams,
  requireVerifiedOrgMember,
} from "@/server/modules/core/auth-session";
import { assertFinancePermission } from "@/server/modules/finance/auth";
import { getPrisma } from "@/server/shared/database/prisma";

const createProductSchema = z.object({
  organizationId: z.string().min(1),
  sku: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).optional().nullable(),
  weightKg: z.string().regex(/^\d+(?:\.\d{1,4})?$/).optional().nullable(),
  volumeM3: z.string().regex(/^\d+(?:\.\d{1,4})?$/).optional().nullable(),
});

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId") ?? "";
    const actor = await requireVerifiedOrgMember(request.headers, organizationId);
    const { page, pageSize, skip } = parsePaginationParams(url);
    const search = url.searchParams.get("search")?.trim();
    const prisma = getPrisma();

    const where = {
      organizationId: actor.organizationId,
      ...(search
        ? {
            OR: [
              { sku: { contains: search, mode: "insensitive" as const } },
              { name: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const total = await prisma.product.count({ where });
    const rows = await prisma.product.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip,
      take: pageSize,
    });

    return Response.json({
      items: rows.map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        description: p.description,
        status: p.status,
        weightKg: p.weightKg?.toString() ?? null,
        volumeM3: p.volumeM3?.toString() ?? null,
        createdAt: p.createdAt.toISOString(),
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
    const parsed = createProductSchema.safeParse(body);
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

    const product = await getPrisma().product.create({
      data: {
        organizationId: actor.organizationId,
        sku: parsed.data.sku.toUpperCase(),
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        weightKg: parsed.data.weightKg ?? null,
        volumeM3: parsed.data.volumeM3 ?? null,
      },
    });
    return Response.json({ product }, { status: 201 });
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
