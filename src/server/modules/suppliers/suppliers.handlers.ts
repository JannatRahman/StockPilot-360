import { PERMISSIONS } from "../../../lib/permissions.ts";
import type { PaginatedResult } from "../../../types/api.ts";
import type { TenantContext } from "../../../types/auth.ts";
import type { PermissionKey } from "../../../types/permission.ts";
import { authorizeRequest } from "../../middleware/authorize.ts";
import type { TenantResolutionInput } from "../../middleware/tenant-context.ts";
import {
  parseJsonBody,
  validateSearchParams,
} from "../../middleware/validate-request.ts";
import { BadRequestError } from "../../shared/errors/app-error.ts";
import {
  apiSuccess,
  withErrorHandler,
} from "../../shared/errors/error-handler.ts";
import { parsePaginationParams } from "../../shared/utils/pagination.ts";
import {
  createSupplierSchema,
  listSuppliersQuerySchema,
  updateSupplierSchema,
} from "./suppliers.schemas.ts";
import {
  createSupplierForTenant,
  deleteSupplierForTenant,
  getSupplierForTenant,
  listSuppliersForTenant,
  updateSupplierForTenant,
  type CreateSupplierInput,
  type SupplierListQuery,
  type SupplierRecord,
  type UpdateSupplierInput,
} from "./suppliers.service.ts";

export interface SuppliersRouteDeps {
  authorize: (
    permission: PermissionKey,
    input: TenantResolutionInput,
  ) => Promise<TenantContext>;
  listSuppliers: (
    tenant: TenantContext,
    query: SupplierListQuery,
  ) => Promise<PaginatedResult<SupplierRecord>>;
  getSupplier: (
    tenant: TenantContext,
    supplierId: string,
  ) => Promise<SupplierRecord>;
  createSupplier: (
    tenant: TenantContext,
    input: CreateSupplierInput,
  ) => Promise<SupplierRecord>;
  updateSupplier: (
    tenant: TenantContext,
    supplierId: string,
    input: UpdateSupplierInput,
  ) => Promise<SupplierRecord>;
  deleteSupplier: (tenant: TenantContext, supplierId: string) => Promise<void>;
}

const defaultDeps: SuppliersRouteDeps = {
  authorize: authorizeRequest,
  listSuppliers: listSuppliersForTenant,
  getSupplier: getSupplierForTenant,
  createSupplier: createSupplierForTenant,
  updateSupplier: updateSupplierForTenant,
  deleteSupplier: deleteSupplierForTenant,
};

export function createSuppliersRouteHandlers(
  deps: SuppliersRouteDeps = defaultDeps,
) {
  const getSuppliers = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.PROCUREMENT_READ, {
      request,
    });
    const pagination = parsePaginationParams(request);
    const query = validateSearchParams(request, listSuppliersQuerySchema);

    const result = await deps.listSuppliers(tenant, {
      ...pagination,
      ...query,
    });

    return apiSuccess(result.items, { meta: result.meta });
  });

  const postSupplier = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.PROCUREMENT_WRITE, {
      request,
    });
    const body = await parseJsonBody(request, createSupplierSchema);

    const created = await deps.createSupplier(tenant, body);
    return apiSuccess(created, { status: 201 });
  });

  const getSupplierById = withErrorHandler(
    async (
      request: Request,
      context: { params: Promise<{ supplierId: string }> },
    ) => {
      const { supplierId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.PROCUREMENT_READ, {
        request,
      });

      const supplier = await deps.getSupplier(tenant, supplierId);
      return apiSuccess(supplier);
    },
  );

  const patchSupplier = withErrorHandler(
    async (
      request: Request,
      context: { params: Promise<{ supplierId: string }> },
    ) => {
      const { supplierId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.PROCUREMENT_WRITE, {
        request,
      });
      const body = await parseJsonBody(request, updateSupplierSchema);

      if (
        body.code === undefined &&
        body.name === undefined &&
        body.email === undefined &&
        body.phone === undefined &&
        body.address === undefined &&
        body.isActive === undefined
      ) {
        throw new BadRequestError("At least one field must be provided to update.");
      }

      const updated = await deps.updateSupplier(tenant, supplierId, body);
      return apiSuccess(updated);
    },
  );

  const deleteSupplierById = withErrorHandler(
    async (
      request: Request,
      context: { params: Promise<{ supplierId: string }> },
    ) => {
      const { supplierId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.PROCUREMENT_WRITE, {
        request,
      });

      await deps.deleteSupplier(tenant, supplierId);
      return apiSuccess({ deleted: true, supplierId });
    },
  );

  return {
    getSuppliers,
    postSupplier,
    getSupplierById,
    patchSupplier,
    deleteSupplierById,
  };
}
