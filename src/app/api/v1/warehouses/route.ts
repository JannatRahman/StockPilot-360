import { PERMISSIONS } from "@/lib/permissions";
import { authorizeRequest } from "@/server/middleware/authorize";
import {
  parseJsonBody,
  validateSearchParams,
} from "@/server/middleware/validate-request";
import {
  createWarehouseSchema,
  listWarehousesQuerySchema,
} from "@/server/modules/warehouses/warehouses.schemas";
import {
  createWarehouse,
  listWarehouses,
} from "@/server/modules/warehouses/warehouses.service";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";
import { parsePaginationParams } from "@/server/shared/utils/pagination";

export const GET = withErrorHandler(async (request: Request) => {
  const tenant = await authorizeRequest(PERMISSIONS.WAREHOUSE_READ, { request });
  const pagination = parsePaginationParams(request);
  const query = validateSearchParams(request, listWarehousesQuerySchema);

  const result = await listWarehouses(tenant.organization.id, {
    ...pagination,
    ...query,
  });

  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withErrorHandler(async (request: Request) => {
  const tenant = await authorizeRequest(PERMISSIONS.WAREHOUSE_CREATE, {
    request,
  });
  const body = await parseJsonBody(request, createWarehouseSchema);

  const created = await createWarehouse(
    tenant.organization.id,
    tenant.user.id,
    body,
  );

  return apiSuccess(created, { status: 201 });
});
