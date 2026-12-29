import { authenticateRequest } from "@/server/middleware/authenticate";
import { listPermissions } from "@/server/modules/permissions/permissions.service";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";

export const GET = withErrorHandler(async (request: Request) => {
  await authenticateRequest(request);
  const permissions = await listPermissions();
  return apiSuccess(permissions);
});
