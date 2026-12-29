import { z } from "zod";
import { resolveFinanceActor } from "@/server/modules/finance/auth";
import { financeErrorResponse } from "@/server/modules/finance/errors";
import { decideStockTransfer, dispatchStockTransfer, receiveStockTransfer, submitStockTransfer } from "@/server/modules/finance/inventory-costing.service";
import { getPrisma } from "@/server/shared/database/prisma";

const quantity = z.string().regex(/^\d+(?:\.\d{1,4})?$/).refine((value) => Number(value) >= 0);
const actionSchema = z.discriminatedUnion("action", [
  z.object({ organizationId: z.string().min(1), action: z.literal("SUBMIT") }),
  z.object({ organizationId: z.string().min(1), action: z.literal("APPROVE") }),
  z.object({ organizationId: z.string().min(1), action: z.literal("REJECT"), reason: z.string().trim().min(1).max(1000) }),
  z.object({ organizationId: z.string().min(1), action: z.literal("DISPATCH"), items: z.array(z.object({ itemId: z.string().min(1), quantity })).min(1) }),
  z.object({ organizationId: z.string().min(1), action: z.literal("RECEIVE"), idempotencyKey: z.string().trim().min(1).max(120), reason: z.string().trim().max(1000).optional(), items: z.array(z.object({ itemId: z.string().min(1), receivedQty: quantity, damagedQty: quantity, missingQty: quantity, reason: z.string().trim().max(1000).optional() })).min(1) }),
]);

export async function POST(request: Request, context: { params: Promise<{ transferId: string }> }) {
  try {
    const { transferId } = await context.params; const body = await request.json().catch(() => null); const parsed = actionSchema.safeParse(body);
    if (!parsed.success) return Response.json({ error: "Validation failed", details: parsed.error.flatten() }, { status: 400 });
    const actor = await resolveFinanceActor(request.headers, parsed.data.organizationId); const prisma = getPrisma();
    const data = parsed.data.action === "SUBMIT" ? await submitStockTransfer(prisma, actor, transferId)
      : parsed.data.action === "APPROVE" || parsed.data.action === "REJECT" ? await decideStockTransfer(prisma, actor, transferId, parsed.data.action, parsed.data.action === "REJECT" ? parsed.data.reason : undefined)
      : parsed.data.action === "DISPATCH" ? await dispatchStockTransfer(prisma, actor, transferId, parsed.data.items)
      : await receiveStockTransfer(prisma, actor, transferId, parsed.data.items, parsed.data.reason, parsed.data.idempotencyKey);
    return Response.json({ data });
  } catch (error) { return financeErrorResponse(error); }
}
