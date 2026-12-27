import { PERMISSIONS } from "../../../lib/permissions.ts";
import type { PaginatedResult } from "../../../types/api.ts";
import type { TenantContext } from "../../../types/auth.ts";
import type {
  InventoryBalanceDto,
  InventoryMutationResult,
  StockMovementDto,
} from "../../../types/inventory.ts";
import type { PermissionKey } from "../../../types/permission.ts";
import { authorizeRequest } from "../../middleware/authorize.ts";
import type { TenantResolutionInput } from "../../middleware/tenant-context.ts";
import {
  parseJsonBody,
  validateSearchParams,
} from "../../middleware/validate-request.ts";
import {
  apiSuccess,
  withErrorHandler,
} from "../../shared/errors/error-handler.ts";
import { parsePaginationParams } from "../../shared/utils/pagination.ts";
import {
  createStockMovementSchema,
  listInventoryQuerySchema,
  listStockAdjustmentsQuerySchema,
  listStockMovementsQuerySchema,
  resolveRequestIdempotencyKey,
  stockAdjustmentSchema,
} from "./inventory.schemas.ts";
import {
  adjustStockForTenant,
  listInventoryBalancesForTenant,
  listStockMovementsForTenant,
  stockInForTenant,
  stockOutForTenant,
  type InventoryBalanceListQuery,
  type StockAdjustmentInput,
  type StockInInput,
  type StockMovementListQuery,
  type StockOutInput,
} from "./inventory.service.ts";

export interface InventoryRouteDeps {
  authorize: (
    permission: PermissionKey,
    input: TenantResolutionInput,
  ) => Promise<TenantContext>;
  listBalances: (
    tenant: TenantContext,
    query: InventoryBalanceListQuery,
  ) => Promise<PaginatedResult<InventoryBalanceDto>>;
  listMovements: (
    tenant: TenantContext,
    query: StockMovementListQuery,
  ) => Promise<PaginatedResult<StockMovementDto>>;
  stockIn: (
    tenant: TenantContext,
    input: StockInInput,
  ) => Promise<InventoryMutationResult>;
  stockOut: (
    tenant: TenantContext,
    input: StockOutInput,
  ) => Promise<InventoryMutationResult>;
  adjustStock: (
    tenant: TenantContext,
    input: StockAdjustmentInput,
  ) => Promise<InventoryMutationResult>;
}

const defaultDeps: InventoryRouteDeps = {
  authorize: authorizeRequest,
  listBalances: listInventoryBalancesForTenant,
  listMovements: listStockMovementsForTenant,
  stockIn: stockInForTenant,
  stockOut: stockOutForTenant,
  adjustStock: adjustStockForTenant,
};

export function createInventoryRouteHandlers(deps: InventoryRouteDeps = defaultDeps) {
  const getInventory = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.INVENTORY_READ, {
      request,
    });
    const pagination = parsePaginationParams(request);
    const query = validateSearchParams(request, listInventoryQuerySchema);

    const result = await deps.listBalances(tenant, {
      ...pagination,
      ...query,
    });

    return apiSuccess(result.items, { meta: result.meta });
  });

  const getStockMovements = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.INVENTORY_READ, {
      request,
    });
    const pagination = parsePaginationParams(request);
    const query = validateSearchParams(request, listStockMovementsQuerySchema);

    const result = await deps.listMovements(tenant, {
      ...pagination,
      ...query,
    });

    return apiSuccess(result.items, { meta: result.meta });
  });

  const postStockMovement = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.INVENTORY_ADJUST, {
      request,
    });
    const body = await parseJsonBody(request, createStockMovementSchema);
    const idempotencyKey = resolveRequestIdempotencyKey(
      request,
      body.idempotencyKey,
    );

    const result =
      body.type === "OUTBOUND"
        ? await deps.stockOut(tenant, {
            productId: body.productId,
            warehouseId: body.warehouseId,
            quantity: body.quantity,
            reference: body.reference,
            note: body.note,
            idempotencyKey,
          })
        : await deps.stockIn(tenant, {
            productId: body.productId,
            warehouseId: body.warehouseId,
            quantity: body.quantity,
            type: body.type,
            reference: body.reference,
            note: body.note,
            idempotencyKey,
          });

    return apiSuccess(result, { status: result.replayed ? 200 : 201 });
  });

  const getStockAdjustments = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.INVENTORY_READ, {
      request,
    });
    const pagination = parsePaginationParams(request);
    const query = validateSearchParams(request, listStockAdjustmentsQuerySchema);

    const result = await deps.listMovements(tenant, {
      ...pagination,
      ...query,
      type: "ADJUSTMENT",
    });

    return apiSuccess(result.items, { meta: result.meta });
  });

  const postStockAdjustment = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.INVENTORY_ADJUST, {
      request,
    });
    const body = await parseJsonBody(request, stockAdjustmentSchema);
    const idempotencyKey = resolveRequestIdempotencyKey(
      request,
      body.idempotencyKey,
    );

    const result = await deps.adjustStock(tenant, {
      productId: body.productId,
      warehouseId: body.warehouseId,
      direction: body.direction,
      quantity: body.quantity,
      reference: body.reference,
      note: body.note,
      idempotencyKey,
    });

    return apiSuccess(result, { status: result.replayed ? 200 : 201 });
  });

  return {
    getInventory,
    getStockMovements,
    postStockMovement,
    getStockAdjustments,
    postStockAdjustment,
  };
}
