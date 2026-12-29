import { resolveFinanceActor, assertFinancePermission } from "@/server/modules/finance/auth";
import { FinanceServiceError, financeErrorResponse } from "@/server/modules/finance/errors";

const unavailable = () => financeErrorResponse(new FinanceServiceError(503, "SERVICE_UNAVAILABLE", "Stock count workflows are temporarily unavailable."));

export async function GET(request: Request) {
  try {
    const organizationId = new URL(request.url).searchParams.get("organizationId") ?? "";
    const actor = await resolveFinanceActor(request.headers, organizationId);
    if (!["STOCK_COUNT_WRITE", "STOCK_COUNT_APPROVE", "STOCK_COUNT_APPLY"].some((permission) => actor.permissions.has(permission))) {
      assertFinancePermission(actor, "STOCK_COUNT_WRITE");
    }
    return unavailable();
  } catch (error) {
    return financeErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    if (typeof body !== "object" || body === null || !("organizationId" in body) || typeof body.organizationId !== "string") {
      return Response.json({ error: "Validation failed", code: "VALIDATION_ERROR" }, { status: 400 });
    }
    const actor = await resolveFinanceActor(request.headers, body.organizationId);
    const action = "action" in body && typeof body.action === "string" ? body.action : null;
    const permission = action === "SUBMIT" ? "STOCK_COUNT_WRITE" : action === "APPROVE" || action === "REJECT" ? "STOCK_COUNT_APPROVE" : action === "APPLY" ? "STOCK_COUNT_APPLY" : action === null ? "STOCK_COUNT_WRITE" : null;
    if (!permission) return Response.json({ error: "Unsupported action", code: "INVALID_ACTION" }, { status: 400 });
    assertFinancePermission(actor, permission, { isMutation: true });
    return unavailable();
  } catch (error) {
    return financeErrorResponse(error);
  }
}
