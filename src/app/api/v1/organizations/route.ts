import { authenticateRequest } from "@/server/middleware/authenticate";
import { parseJsonBody, v } from "@/server/middleware/validate-request";
import {
  createOrganization,
  listUserOrganizations,
} from "@/server/modules/organizations/organizations.service";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";

const createOrganizationSchema = v.object({
  name: v.string({ minLength: 2, maxLength: 100 }),
  slug: v.optional(
    v.string({
      minLength: 2,
      maxLength: 64,
      pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/i,
      patternMessage:
        "Slug must contain only letters, numbers, and single hyphens.",
    }),
  ),
});

export const GET = withErrorHandler(async (request: Request) => {
  const session = await authenticateRequest(request);
  const organizations = await listUserOrganizations(session.user.id);
  return apiSuccess(organizations);
});

export const POST = withErrorHandler(async (request: Request) => {
  const session = await authenticateRequest(request);
  const body = await parseJsonBody(request, createOrganizationSchema);
  const result = await createOrganization(session.user.id, body);
  return apiSuccess(result, { status: 201 });
});
