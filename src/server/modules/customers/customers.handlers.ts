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
import { apiSuccess, withErrorHandler } from "../../shared/errors/error-handler.ts";
import { parsePaginationParams } from "../../shared/utils/pagination.ts";
import {
  createCustomerSchema,
  listCustomersQuerySchema,
  updateCustomerSchema,
} from "./customers.schemas.ts";
import {
  createCustomerForTenant,
  deleteCustomerForTenant,
  getCustomerForTenant,
  listCustomersForTenant,
  updateCustomerForTenant,
  type CreateCustomerInput,
  type CustomerListQuery,
  type CustomerRecord,
  type UpdateCustomerInput,
} from "./customers.service.ts";

export interface CustomersRouteDeps {
  authorize: (
    permission: PermissionKey,
    input: TenantResolutionInput,
  ) => Promise<TenantContext>;
  listCustomers: (
    tenant: TenantContext,
    query: CustomerListQuery,
  ) => Promise<PaginatedResult<CustomerRecord>>;
  getCustomer: (tenant: TenantContext, customerId: string) => Promise<CustomerRecord>;
  createCustomer: (tenant: TenantContext, input: CreateCustomerInput) => Promise<CustomerRecord>;
  updateCustomer: (
    tenant: TenantContext,
    customerId: string,
    input: UpdateCustomerInput,
  ) => Promise<CustomerRecord>;
  deleteCustomer: (tenant: TenantContext, customerId: string) => Promise<void>;
}

const defaultDeps: CustomersRouteDeps = {
  authorize: authorizeRequest,
  listCustomers: listCustomersForTenant,
  getCustomer: getCustomerForTenant,
  createCustomer: createCustomerForTenant,
  updateCustomer: updateCustomerForTenant,
  deleteCustomer: deleteCustomerForTenant,
};

export function createCustomersRouteHandlers(deps: CustomersRouteDeps = defaultDeps) {
  const getCustomers = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.SALES_READ, { request });
    const pagination = parsePaginationParams(request);
    const query = validateSearchParams(request, listCustomersQuerySchema);
    const result = await deps.listCustomers(tenant, { ...pagination, ...query });
    return apiSuccess(result.items, { meta: result.meta });
  });

  const postCustomer = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.SALES_WRITE, { request });
    const body = await parseJsonBody(request, createCustomerSchema);
    const customer = await deps.createCustomer(tenant, body);
    return apiSuccess(customer, { status: 201 });
  });

  const getCustomerById = withErrorHandler(
    async (request: Request, context: { params: Promise<{ customerId: string }> }) => {
      const { customerId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.SALES_READ, { request });
      return apiSuccess(await deps.getCustomer(tenant, customerId));
    },
  );

  const patchCustomer = withErrorHandler(
    async (request: Request, context: { params: Promise<{ customerId: string }> }) => {
      const { customerId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.SALES_WRITE, { request });
      const body = await parseJsonBody(request, updateCustomerSchema);
      if (
        body.name === undefined &&
        body.email === undefined &&
        body.phone === undefined &&
        body.address === undefined &&
        body.isActive === undefined
      ) {
        throw new BadRequestError("At least one field must be provided to update.");
      }
      return apiSuccess(await deps.updateCustomer(tenant, customerId, body));
    },
  );

  const deleteCustomerById = withErrorHandler(
    async (request: Request, context: { params: Promise<{ customerId: string }> }) => {
      const { customerId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.SALES_WRITE, { request });
      await deps.deleteCustomer(tenant, customerId);
      return apiSuccess({ deleted: true, customerId });
    },
  );

  return { getCustomers, postCustomer, getCustomerById, patchCustomer, deleteCustomerById };
}
