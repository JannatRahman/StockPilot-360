import { PERMISSIONS } from "@/lib/permissions";
import { authorizeRequest } from "@/server/middleware/authorize";
import { parseJsonBody } from "@/server/middleware/validate-request";
import { updateWarehouseSchema } from "@/server/modules/warehouses/warehouses.schemas";
import {
  deleteWarehouse,
  getWarehouse,
  updateWarehouse,
} from "@/server/modules/warehouses/warehouses.service";
import { BadRequestError } from "@/server/shared/errors/app-error";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";

export const GET = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ warehouseId: string }> },
  ) => {
    const { warehouseId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.WAREHOUSE_READ, {
      request,
    });
    const warehouse = await getWarehouse(tenant.organization.id, warehouseId);
    return apiSuccess(warehouse);
  },
);

export const PATCH = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ warehouseId: string }> },
  ) => {
    const { warehouseId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.WAREHOUSE_UPDATE, {
      request,
    });
    const body = await parseJsonBody(request, updateWarehouseSchema);

    if (
      body.code === undefined &&
      body.name === undefined &&
      body.isActive === undefined
    ) {
      throw new BadRequestError("At least one field must be provided to update.");
    }

    const updated = await updateWarehouse(
      tenant.organization.id,
      tenant.user.id,
      warehouseId,
      body,
    );
    return apiSuccess(updated);
  },
);

export const DELETE = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ warehouseId: string }> },
  ) => {
    const { warehouseId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.WAREHOUSE_DELETE, {
      request,
    });
    await deleteWarehouse(tenant.organization.id, tenant.user.id, warehouseId);
    return apiSuccess({ deleted: true, warehouseId });
  },
);
