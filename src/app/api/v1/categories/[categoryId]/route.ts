import { PERMISSIONS } from "@/lib/permissions";
import { authorizeRequest } from "@/server/middleware/authorize";
import { parseJsonBody } from "@/server/middleware/validate-request";
import { updateCategorySchema } from "@/server/modules/categories/categories.schemas";
import {
  deleteCategory,
  getCategory,
  updateCategory,
} from "@/server/modules/categories/categories.service";
import { BadRequestError } from "@/server/shared/errors/app-error";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";

export const GET = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ categoryId: string }> },
  ) => {
    const { categoryId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.CATEGORY_READ, {
      request,
    });
    const category = await getCategory(tenant.organization.id, categoryId);
    return apiSuccess(category);
  },
);

export const PATCH = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ categoryId: string }> },
  ) => {
    const { categoryId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.CATEGORY_UPDATE, {
      request,
    });
    const body = await parseJsonBody(request, updateCategorySchema);

    if (body.name === undefined && body.description === undefined) {
      throw new BadRequestError("At least one field must be provided to update.");
    }

    const updated = await updateCategory(
      tenant.organization.id,
      tenant.user.id,
      categoryId,
      body,
    );
    return apiSuccess(updated);
  },
);

export const DELETE = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ categoryId: string }> },
  ) => {
    const { categoryId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.CATEGORY_DELETE, {
      request,
    });
    await deleteCategory(tenant.organization.id, tenant.user.id, categoryId);
    return apiSuccess({ deleted: true, categoryId });
  },
);
