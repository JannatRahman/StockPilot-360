import { PERMISSIONS } from "../../../lib/permissions.ts";
import type { PaginatedResult } from "../../../types/api.ts";
import type { TenantContext } from "../../../types/auth.ts";
import type { PermissionKey, PermissionRequirement } from "../../../types/permission.ts";
import { authorizeRequest } from "../../middleware/authorize.ts";
import type { TenantResolutionInput } from "../../middleware/tenant-context.ts";
import { validateSearchParams } from "../../middleware/validate-request.ts";
import { apiSuccess, withErrorHandler } from "../../shared/errors/error-handler.ts";
import { inventoryReportRepository } from "./inventory-reports.persistence.ts";
import {
  inventoryBalancesReportSchema,
  inventoryMovementSummarySchema,
  inventoryMovementsReportSchema,
  inventoryProductsReportSchema,
  inventoryWarehousesReportSchema,
  parseOptionalUtcRange,
  parseReportPagination,
  parseRequiredUtcRange,
} from "./inventory-reports.schemas.ts";
import {
  listCurrentBalancesReport,
  listProductStockReport,
  listStockMovementReport,
  listWarehouseStockReport,
  summarizeStockMovements,
  type BalanceReportQuery,
  type GroupReportQuery,
  type InventoryBalanceReportItem,
  type InventoryGroupReportItem,
  type InventoryMovementReportItem,
  type InventoryMovementSummary,
  type InventoryReportRepository,
  type MovementReportQuery,
  type MovementSummaryQuery,
} from "./inventory-reports.service.ts";

type ReportRequirement = PermissionKey | PermissionRequirement;

export interface InventoryReportHandlerDeps {
  authorize(requirement: ReportRequirement, input: TenantResolutionInput): Promise<TenantContext>;
  listBalances(organizationId: string, query: BalanceReportQuery): Promise<PaginatedResult<InventoryBalanceReportItem>>;
  listProducts(organizationId: string, query: GroupReportQuery): Promise<PaginatedResult<InventoryGroupReportItem>>;
  listWarehouses(organizationId: string, query: GroupReportQuery): Promise<PaginatedResult<InventoryGroupReportItem>>;
  listMovements(organizationId: string, query: MovementReportQuery): Promise<PaginatedResult<InventoryMovementReportItem>>;
  summarizeMovements(organizationId: string, query: MovementSummaryQuery): Promise<InventoryMovementSummary>;
}

function createDefaultDeps(repo: InventoryReportRepository): InventoryReportHandlerDeps {
  return {
    authorize: authorizeRequest,
    listBalances: (organizationId, query) => listCurrentBalancesReport(repo, organizationId, query),
    listProducts: (organizationId, query) => listProductStockReport(repo, organizationId, query),
    listWarehouses: (organizationId, query) => listWarehouseStockReport(repo, organizationId, query),
    listMovements: (organizationId, query) => listStockMovementReport(repo, organizationId, query),
    summarizeMovements: (organizationId, query) => summarizeStockMovements(repo, organizationId, query),
  };
}

const allInventoryReportPermissions: PermissionRequirement = {
  allOf: [PERMISSIONS.REPORT_READ, PERMISSIONS.INVENTORY_READ],
};

function authorizeReport(deps: InventoryReportHandlerDeps, request: Request) {
  return deps.authorize(allInventoryReportPermissions, { request });
}

export function createInventoryReportHandlers(
  deps: InventoryReportHandlerDeps = createDefaultDeps(inventoryReportRepository),
) {
  const getBalances = withErrorHandler(async (request: Request) => {
    const tenant = await authorizeReport(deps, request);
    const query = validateSearchParams(request, inventoryBalancesReportSchema);
    const pagination = parseReportPagination(query);
    const result = await deps.listBalances(tenant.organization.id, {
      ...pagination,
      productId: query.productId,
      warehouseId: query.warehouseId,
      includeZero: query.includeZero,
      sortBy: query.sortBy === "productId" || query.sortBy === "warehouseId" ? query.sortBy : "updatedAt",
    });
    return apiSuccess(result.items, { meta: result.meta });
  });

  const getProducts = withErrorHandler(async (request: Request) => {
    const tenant = await authorizeReport(deps, request);
    const query = validateSearchParams(request, inventoryProductsReportSchema);
    const pagination = parseReportPagination(query);
    const result = await deps.listProducts(tenant.organization.id, {
      ...pagination,
      productId: query.productId,
      warehouseId: query.warehouseId,
      includeZero: query.includeZero,
      sortBy: query.sortBy ?? "name",
    });
    return apiSuccess(result.items, { meta: result.meta });
  });

  const getWarehouses = withErrorHandler(async (request: Request) => {
    const tenant = await authorizeReport(deps, request);
    const query = validateSearchParams(request, inventoryWarehousesReportSchema);
    const pagination = parseReportPagination(query);
    const result = await deps.listWarehouses(tenant.organization.id, {
      ...pagination,
      productId: query.productId,
      warehouseId: query.warehouseId,
      includeZero: query.includeZero,
      sortBy: query.sortBy ?? "name",
    });
    return apiSuccess(result.items, { meta: result.meta });
  });

  const getMovements = withErrorHandler(async (request: Request) => {
    const tenant = await authorizeReport(deps, request);
    const query = validateSearchParams(request, inventoryMovementsReportSchema);
    const pagination = parseReportPagination(query);
    const range = parseOptionalUtcRange(query);
    const result = await deps.listMovements(tenant.organization.id, {
      ...pagination,
      productId: query.productId,
      warehouseId: query.warehouseId,
      type: query.type,
      direction: query.direction,
      range,
      sortBy: query.sortBy ?? "occurredAt",
    });
    return apiSuccess(result.items, {
      meta: {
        ...result.meta,
        ...(range ? { range: { start: range.start.toISOString(), end: range.end.toISOString() } } : {}),
      },
    });
  });

  const getMovementSummary = withErrorHandler(async (request: Request) => {
    const tenant = await authorizeReport(deps, request);
    const query = validateSearchParams(request, inventoryMovementSummarySchema);
    const range = parseRequiredUtcRange(query);
    const result = await deps.summarizeMovements(tenant.organization.id, {
      productId: query.productId,
      warehouseId: query.warehouseId,
      type: query.type,
      direction: query.direction,
      range,
    });
    return apiSuccess(result, {
      meta: { range: { start: range.start.toISOString(), end: range.end.toISOString() } },
    });
  });

  return { getBalances, getProducts, getWarehouses, getMovements, getMovementSummary };
}
