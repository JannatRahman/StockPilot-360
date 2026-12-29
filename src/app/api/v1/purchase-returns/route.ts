import { coreApiErrorResponse, requireVerifiedOrgMember } from "@/server/modules/core/auth-session";
import { assertFinancePermission } from "@/server/modules/finance/auth";
import { FinanceServiceError, financeErrorResponse } from "@/server/modules/finance/errors";

const unavailable = () => financeErrorResponse(new FinanceServiceError(503, "SERVICE_UNAVAILABLE", "Purchase return workflows are temporarily unavailable."));

function readOrganizationId(body: unknown): string | null {
  if (typeof body !== "object" || body === null || !("organizationId" in body) || typeof body.organizationId !== "string") return null;
  return body.organizationId;
}

export async function GET(request: Request) {
  try {
    const organizationId = new URL(request.url).searchParams.get("organizationId") ?? "";
    await requireVerifiedOrgMember(request.headers, organizationId);
    return unavailable();
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    const organizationId = readOrganizationId(body);
    if (!organizationId) return Response.json({ error: "Validation failed", code: "VALIDATION_ERROR" }, { status: 400 });
    const actor = await requireVerifiedOrgMember(request.headers, organizationId);
    assertFinancePermission(actor, "PURCHASE_RETURN_WRITE", { isMutation: true });
    return unavailable();
  } catch (error) {
    return financeErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);
    const organizationId = readOrganizationId(body);
    if (!organizationId || typeof body !== "object" || body === null || !("action" in body) || typeof body.action !== "string") {
      return Response.json({ error: "Validation failed", code: "VALIDATION_ERROR" }, { status: 400 });
    }
    const actor = await requireVerifiedOrgMember(request.headers, organizationId);
    const permission = body.action === "APPROVE" || body.action === "REJECT" ? "PURCHASE_RETURN_APPROVE" : "PURCHASE_RETURN_WRITE";
    assertFinancePermission(actor, permission, { isMutation: true });
    return unavailable();
  } catch (error) {
    return financeErrorResponse(error);
  }
}
