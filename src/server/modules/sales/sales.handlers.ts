import { PERMISSIONS } from "../../../lib/permissions.ts";
import type { PaginatedResult } from "../../../types/api.ts";
import type { TenantContext } from "../../../types/auth.ts";
import type { PermissionKey } from "../../../types/permission.ts";
import { authorizeRequest } from "../../middleware/authorize.ts";
import type { TenantResolutionInput } from "../../middleware/tenant-context.ts";
import { parseJsonBody, validateSearchParams } from "../../middleware/validate-request.ts";
import { BadRequestError } from "../../shared/errors/app-error.ts";
import { apiSuccess, withErrorHandler } from "../../shared/errors/error-handler.ts";
import { parsePaginationParams } from "../../shared/utils/pagination.ts";
import { resolveRequestIdempotencyKey } from "../inventory/inventory.schemas.ts";
import {
  createSalesOrderSchema,
  listSalesOrdersQuerySchema,
  updateSalesOrderSchema,
} from "./sales.schemas.ts";
import {
  cancelSalesOrderForTenant,
  confirmSalesOrderForTenant,
  createSalesOrderForTenant,
  fulfillSalesOrderForTenant,
  getSalesOrderForTenant,
  listSalesOrdersForTenant,
  updateSalesOrderForTenant,
  type CreateSalesOrderInput,
  type SalesOrderDto,
  type SalesOrderFulfillmentResult,
  type SalesOrderListQuery,
  type SalesOrderMutationResult,
  type UpdateSalesOrderInput,
} from "./sales.service.ts";

export interface SalesRouteDeps {
  authorize: (permission: PermissionKey, input: TenantResolutionInput) => Promise<TenantContext>;
  listSalesOrders: (tenant: TenantContext, query: SalesOrderListQuery) => Promise<PaginatedResult<SalesOrderDto>>;
  getSalesOrder: (tenant: TenantContext, salesOrderId: string) => Promise<SalesOrderDto>;
  createSalesOrder: (tenant: TenantContext, input: CreateSalesOrderInput) => Promise<SalesOrderMutationResult>;
  updateSalesOrder: (tenant: TenantContext, salesOrderId: string, input: UpdateSalesOrderInput) => Promise<SalesOrderDto>;
  confirmSalesOrder: (tenant: TenantContext, salesOrderId: string) => Promise<SalesOrderMutationResult>;
  cancelSalesOrder: (tenant: TenantContext, salesOrderId: string) => Promise<SalesOrderMutationResult>;
  fulfillSalesOrder: (tenant: TenantContext, salesOrderId: string) => Promise<SalesOrderFulfillmentResult>;
}

const defaultDeps: SalesRouteDeps = {
  authorize: authorizeRequest,
  listSalesOrders: listSalesOrdersForTenant,
  getSalesOrder: getSalesOrderForTenant,
  createSalesOrder: createSalesOrderForTenant,
  updateSalesOrder: updateSalesOrderForTenant,
  confirmSalesOrder: confirmSalesOrderForTenant,
  cancelSalesOrder: cancelSalesOrderForTenant,
  fulfillSalesOrder: fulfillSalesOrderForTenant,
};

export function createSalesRouteHandlers(deps: SalesRouteDeps = defaultDeps) {
  const getSalesOrders = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.SALES_READ, { request });
    const pagination = parsePaginationParams(request);
    const query = validateSearchParams(request, listSalesOrdersQuerySchema);
    const result = await deps.listSalesOrders(tenant, { ...pagination, ...query });
    return apiSuccess(result.items, { meta: result.meta });
  });

  const postSalesOrder = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.SALES_WRITE, { request });
    const body = await parseJsonBody(request, createSalesOrderSchema);
    const idempotencyKey = resolveRequestIdempotencyKey(request, body.idempotencyKey);
    const result = await deps.createSalesOrder(tenant, { ...body, idempotencyKey });
    return apiSuccess(result.salesOrder, { status: result.replayed ? 200 : 201, meta: { replayed: result.replayed } });
  });

  const getSalesOrderById = withErrorHandler(
    async (request: Request, context: { params: Promise<{ salesOrderId: string }> }) => {
      const { salesOrderId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.SALES_READ, { request });
      return apiSuccess(await deps.getSalesOrder(tenant, salesOrderId));
    },
  );

  const patchSalesOrder = withErrorHandler(
    async (request: Request, context: { params: Promise<{ salesOrderId: string }> }) => {
      const { salesOrderId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.SALES_WRITE, { request });
      const body = await parseJsonBody(request, updateSalesOrderSchema);
      if (
        body.customerId === undefined &&
        body.warehouseId === undefined &&
        body.note === undefined &&
        body.items === undefined
      ) throw new BadRequestError("At least one field must be provided to update.");
      return apiSuccess(await deps.updateSalesOrder(tenant, salesOrderId, body));
    },
  );

  const postConfirmSalesOrder = withErrorHandler(
    async (request: Request, context: { params: Promise<{ salesOrderId: string }> }) => {
      const { salesOrderId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.SALES_WRITE, { request });
      const result = await deps.confirmSalesOrder(tenant, salesOrderId);
      return apiSuccess(result.salesOrder, { meta: { replayed: result.replayed } });
    },
  );

  const postCancelSalesOrder = withErrorHandler(
    async (request: Request, context: { params: Promise<{ salesOrderId: string }> }) => {
      const { salesOrderId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.SALES_WRITE, { request });
      const result = await deps.cancelSalesOrder(tenant, salesOrderId);
      return apiSuccess(result.salesOrder, { meta: { replayed: result.replayed } });
    },
  );

  const postFulfillSalesOrder = withErrorHandler(
    async (request: Request, context: { params: Promise<{ salesOrderId: string }> }) => {
      const { salesOrderId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.SALES_WRITE, { request });
      const result = await deps.fulfillSalesOrder(tenant, salesOrderId);
      return apiSuccess(result, { meta: { replayed: result.replayed } });
    },
  );

  return {
    getSalesOrders,
    postSalesOrder,
    getSalesOrderById,
    patchSalesOrder,
    postConfirmSalesOrder,
    postCancelSalesOrder,
    postFulfillSalesOrder,
  };
}
