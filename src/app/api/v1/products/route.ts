import { PERMISSIONS } from "@/lib/permissions";
import { authorizeRequest } from "@/server/middleware/authorize";
import {
  parseJsonBody,
  validateSearchParams,
} from "@/server/middleware/validate-request";
import {
  createProductSchema,
  listProductsQuerySchema,
} from "@/server/modules/products/products.schemas";
import {
  createProduct,
  listProducts,
} from "@/server/modules/products/products.service";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";
import { parsePaginationParams } from "@/server/shared/utils/pagination";

export const GET = withErrorHandler(async (request: Request) => {
  const tenant = await authorizeRequest(PERMISSIONS.PRODUCT_READ, { request });
  const pagination = parsePaginationParams(request);
  const query = validateSearchParams(request, listProductsQuerySchema);

  const result = await listProducts(tenant.organization.id, {
    ...pagination,
    ...query,
  });

  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withErrorHandler(async (request: Request) => {
  const tenant = await authorizeRequest(PERMISSIONS.PRODUCT_CREATE, { request });
  const body = await parseJsonBody(request, createProductSchema);

  const created = await createProduct(
    tenant.organization.id,
    tenant.user.id,
    body,
  );

  return apiSuccess(created, { status: 201 });
});
