import { PERMISSIONS } from "@/lib/permissions";
import { authorizeRequest } from "@/server/middleware/authorize";
import {
  parseJsonBody,
  validateSearchParams,
} from "@/server/middleware/validate-request";
import {
  createCategorySchema,
  listCategoriesQuerySchema,
} from "@/server/modules/categories/categories.schemas";
import {
  createCategory,
  listCategories,
} from "@/server/modules/categories/categories.service";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";
import { parsePaginationParams } from "@/server/shared/utils/pagination";

export const GET = withErrorHandler(async (request: Request) => {
  const tenant = await authorizeRequest(PERMISSIONS.CATEGORY_READ, { request });
  const pagination = parsePaginationParams(request);
  const query = validateSearchParams(request, listCategoriesQuerySchema);

  const result = await listCategories(tenant.organization.id, {
    ...pagination,
    ...query,
  });

  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withErrorHandler(async (request: Request) => {
  const tenant = await authorizeRequest(PERMISSIONS.CATEGORY_CREATE, { request });
  const body = await parseJsonBody(request, createCategorySchema);

  const created = await createCategory(
    tenant.organization.id,
    tenant.user.id,
    body,
  );

  return apiSuccess(created, { status: 201 });
});
