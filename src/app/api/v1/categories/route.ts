import {
  coreApiErrorResponse,
  requireVerifiedSessionUser,
} from "@/server/modules/core/auth-session";

export async function GET(request: Request) {
  try {
    await requireVerifiedSessionUser(request.headers);
    return Response.json(
      { error: "Categories model is not yet provisioned in the database schema.", code: "NOT_IMPLEMENTED" },
      { status: 501 },
    );
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
