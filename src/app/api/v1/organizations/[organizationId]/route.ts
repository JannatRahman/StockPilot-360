import { PERMISSIONS } from "@/lib/permissions";
import { authorizeRequest } from "@/server/middleware/authorize";
import { parseJsonBody, v } from "@/server/middleware/validate-request";
import {
  getOrganizationDetails,
  updateOrganization,
} from "@/server/modules/organizations/organizations.service";
import { BadRequestError } from "@/server/shared/errors/app-error";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";

const updateOrganizationSchema = v.object({
  name: v.optional(v.string({ minLength: 2, maxLength: 100 })),
  slug: v.optional(
    v.string({
      minLength: 2,
      maxLength: 64,
      pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/i,
      patternMessage:
        "Slug must contain only letters, numbers, and single hyphens.",
    }),
  ),
  status: v.optional(v.enum(["ACTIVE", "SUSPENDED"])),
});

export const GET = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ organizationId: string }> },
  ) => {
    const { organizationId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.ORGANIZATION_READ, {
      request,
      organizationId,
    });
    const details = await getOrganizationDetails(tenant.organization.id);
    return apiSuccess(details);
  },
);

export const PATCH = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ organizationId: string }> },
  ) => {
    const { organizationId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.ORGANIZATION_UPDATE, {
      request,
      organizationId,
    });
    const body = await parseJsonBody(request, updateOrganizationSchema);
    if (
      body.name === undefined &&
      body.slug === undefined &&
      body.status === undefined
    ) {
      throw new BadRequestError("At least one field must be provided to update.");
    }
    const updated = await updateOrganization(
      tenant.organization.id,
      tenant.user.id,
      body,
    );
    return apiSuccess(updated);
  },
);
