import { coreApiErrorResponse, requireVerifiedOrgMember } from "@/server/modules/core/auth-session";
import { assertFinancePermission } from "@/server/modules/finance/auth";
import { FinanceServiceError, financeErrorResponse } from "@/server/modules/finance/errors";

const unavailable = () => new FinanceServiceError(503, "SERVICE_UNAVAILABLE", "Purchase requisition workflows are temporarily unavailable.");
const unavailableResponse = () => financeErrorResponse(unavailable());

export async function GET(request: Request) {
  try {
    const organizationId = new URL(request.url).searchParams.get("organizationId") ?? "";
    await requireVerifiedOrgMember(request.headers, organizationId);
    return unavailableResponse();
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    if (typeof body !== "object" || body === null || !("organizationId" in body) || typeof body.organizationId !== "string" || !("action" in body) || typeof body.action !== "string") {
      return Response.json({ error: "Validation failed", code: "VALIDATION_ERROR" }, { status: 400 });
    }
    const actor = await requireVerifiedOrgMember(request.headers, body.organizationId);
    const permission = body.action === "CREATE" ? "PURCHASE_REQUISITION_WRITE" : body.action === "QUOTE" ? "SUPPLIER_QUOTATION_WRITE" : body.action === "GENERATE_PO" ? "PURCHASE_ORDER_WRITE" : null;
    if (!permission) return Response.json({ error: "Unsupported action", code: "INVALID_ACTION" }, { status: 400 });
    assertFinancePermission(actor, permission, { isMutation: true });
    return unavailableResponse();
  } catch (error) {
    return financeErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    if (typeof body !== "object" || body === null || !("organizationId" in body) || typeof body.organizationId !== "string" || !("action" in body) || typeof body.action !== "string") {
      return Response.json({ error: "Validation failed", code: "VALIDATION_ERROR" }, { status: 400 });
    }
    const actor = await requireVerifiedOrgMember(request.headers, body.organizationId);
    const permission = body.action === "SUBMIT" ? "PURCHASE_REQUISITION_WRITE" : body.action === "APPROVE" || body.action === "REJECT" ? "PURCHASE_REQUISITION_APPROVE" : null;
    if (!permission) return Response.json({ error: "Unsupported action", code: "INVALID_ACTION" }, { status: 400 });
    assertFinancePermission(actor, permission, { isMutation: true });
    return unavailableResponse();
  } catch (error) {
    return financeErrorResponse(error);
  }
}
