import {
  coreApiErrorResponse,
  requireVerifiedSessionUser,
} from "@/server/modules/core/auth-session";

export async function GET(request: Request) {
  try {
    await requireVerifiedSessionUser(request.headers);
    return Response.json(
      { error: "File uploads storage integration is not yet configured.", code: "NOT_IMPLEMENTED" },
      { status: 501 },
    );
  } catch (error) {
    return coreApiErrorResponse(error);
  }
}
