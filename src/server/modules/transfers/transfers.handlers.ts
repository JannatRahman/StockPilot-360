import { PERMISSIONS } from "../../../lib/permissions.ts";
import type { PaginatedResult } from "../../../types/api.ts";
import type { TenantContext } from "../../../types/auth.ts";
import type {
  StockMovementDto,
  WarehouseTransferResult,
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
  listTransfersQuerySchema,
  resolveRequestIdempotencyKey,
  transferStockSchema,
} from "../inventory/inventory.schemas.ts";
import {
  listTransfersForTenant,
  transferStockForTenant,
  type TransferListQuery,
  type TransferStockInput,
} from "./transfers.service.ts";

export interface TransfersRouteDeps {
  authorize: (
    permission: PermissionKey,
    input: TenantResolutionInput,
  ) => Promise<TenantContext>;
  listTransfers: (
    tenant: TenantContext,
    query: TransferListQuery,
  ) => Promise<PaginatedResult<StockMovementDto>>;
  transferStock: (
    tenant: TenantContext,
    input: TransferStockInput,
  ) => Promise<WarehouseTransferResult>;
}

const defaultDeps: TransfersRouteDeps = {
  authorize: authorizeRequest,
  listTransfers: listTransfersForTenant,
  transferStock: transferStockForTenant,
};

export function createTransfersRouteHandlers(
  deps: TransfersRouteDeps = defaultDeps,
) {
  const getTransfers = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.INVENTORY_READ, {
      request,
    });
    const pagination = parsePaginationParams(request);
    const query = validateSearchParams(request, listTransfersQuerySchema);

    const result = await deps.listTransfers(tenant, {
      ...pagination,
      ...query,
    });

    return apiSuccess(result.items, { meta: result.meta });
  });

  const postTransfer = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.INVENTORY_TRANSFER, {
      request,
    });
    const body = await parseJsonBody(request, transferStockSchema);
    const idempotencyKey = resolveRequestIdempotencyKey(
      request,
      body.idempotencyKey,
    );

    const result = await deps.transferStock(tenant, {
      sourceWarehouseId: body.sourceWarehouseId,
      destinationWarehouseId: body.destinationWarehouseId,
      productId: body.productId,
      quantity: body.quantity,
      reference: body.reference,
      note: body.note,
      idempotencyKey,
    });

    return apiSuccess(result, { status: result.replayed ? 200 : 201 });
  });

  return {
    getTransfers,
    postTransfer,
  };
}
