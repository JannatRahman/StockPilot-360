import type { StockMovementDirection, StockMovementType } from "../../../generated/prisma-client/enums.ts";
import { Decimal } from "../../../generated/prisma-client/internal/prismaNamespace.ts";
import type { PaginatedResult, PaginationMeta } from "../../../types/api.ts";
import { NotFoundError } from "../../shared/errors/app-error.ts";
import { formatDecimal, toDecimal } from "../inventory/inventory.decimal.ts";
import type { UtcDateRange } from "./inventory-reports.schemas.ts";

export interface InventoryReportBalanceRow {
  organizationId: string;
  productId: string;
  warehouseId: string;
  quantity: Decimal;
  reservedQuantity: Decimal;
  updatedAt: Date;
  product: { id: string; sku: string; name: string; status: string };
  warehouse: { id: string; code: string; name: string; isActive: boolean };
}

export interface InventoryReportMovementRow {
  id: string;
  organizationId: string;
  productId: string;
  warehouseId: string;
  type: StockMovementType;
  direction: StockMovementDirection;
  quantity: Decimal;
  balanceAfter: Decimal;
  reference: string | null;
  note: string | null;
  occurredAt: Date;
  product: { id: string; sku: string; name: string };
  warehouse: { id: string; code: string; name: string };
}

export interface InventoryReportRepository {
  findProduct(organizationId: string, productId: string): Promise<{ id: string } | null>;
  findWarehouse(organizationId: string, warehouseId: string): Promise<{ id: string } | null>;
  findBalances(input: {
    organizationId: string;
    productId?: string;
    warehouseId?: string;
    includeZero: boolean;
    skip: number;
    take: number;
    sortBy: "updatedAt" | "productId" | "warehouseId";
    sortOrder: "asc" | "desc";
  }): Promise<InventoryReportBalanceRow[]>;
  countBalances(input: {
    organizationId: string;
    productId?: string;
    warehouseId?: string;
    includeZero: boolean;
  }): Promise<number>;
  groupBalancesByProduct(input: {
    organizationId: string;
    productId?: string;
    warehouseId?: string;
    includeZero: boolean;
    skip: number;
    take: number;
    sortBy: string;
    sortOrder: "asc" | "desc";
  }): Promise<{ total: number; items: Array<{
    productId: string;
    sku: string;
    name: string;
    status: string;
    quantity: Decimal | string;
    reservedQuantity: Decimal | string;
  }> }>;
  groupBalancesByWarehouse(input: {
    organizationId: string;
    productId?: string;
    includeZero: boolean;
    warehouseId?: string;
    skip: number;
    take: number;
    sortBy: string;
    sortOrder: "asc" | "desc";
  }): Promise<{ total: number; items: Array<{
    warehouseId: string;
    code: string;
    name: string;
    isActive: boolean;
    quantity: Decimal | string;
    reservedQuantity: Decimal | string;
  }> }>;
  findMovements(input: {
    organizationId: string;
    productId?: string;
    warehouseId?: string;
    type?: StockMovementType;
    direction?: StockMovementDirection;
    range?: UtcDateRange;
    skip: number;
    take: number;
    sortBy: "occurredAt" | "productId" | "warehouseId" | "quantity";
    sortOrder: "asc" | "desc";
  }): Promise<InventoryReportMovementRow[]>;
  countMovements(input: {
    organizationId: string;
    productId?: string;
    warehouseId?: string;
    type?: StockMovementType;
    direction?: StockMovementDirection;
    range?: UtcDateRange;
  }): Promise<number>;
  aggregateMovements(input: {
    organizationId: string;
    productId?: string;
    warehouseId?: string;
    type?: StockMovementType;
    direction?: StockMovementDirection;
    range: UtcDateRange;
  }): Promise<{ count: number; quantity: Decimal | null }>;
}

export interface BalanceReportQuery {
  productId?: string;
  warehouseId?: string;
  includeZero?: boolean;
  page: number;
  pageSize: number;
  skip: number;
  take: number;
  sortBy: "updatedAt" | "productId" | "warehouseId";
  sortOrder: "asc" | "desc";
}

export interface GroupReportQuery {
  productId?: string;
  warehouseId?: string;
  includeZero?: boolean;
  page: number;
  pageSize: number;
  skip: number;
  take: number;
  sortBy: string;
  sortOrder: "asc" | "desc";
}

export interface MovementReportQuery {
  productId?: string;
  warehouseId?: string;
  type?: StockMovementType;
  direction?: StockMovementDirection;
  range?: UtcDateRange;
  page: number;
  pageSize: number;
  skip: number;
  take: number;
  sortBy: "occurredAt" | "productId" | "warehouseId" | "quantity";
  sortOrder: "asc" | "desc";
}

export interface MovementSummaryQuery {
  productId?: string;
  warehouseId?: string;
  type?: StockMovementType;
  direction?: StockMovementDirection;
  range: UtcDateRange;
}

export interface InventoryBalanceReportItem {
  productId: string;
  sku: string;
  productName: string;
  productStatus: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  quantity: string;
  reservedQuantity: string;
  availableQuantity: string;
  updatedAt: Date;
}

export interface InventoryGroupReportItem {
  id: string;
  code: string;
  name: string;
  status?: string;
  isActive?: boolean;
  quantity: string;
  reservedQuantity: string;
  availableQuantity: string;
}

export interface InventoryMovementReportItem {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  type: StockMovementType;
  direction: StockMovementDirection;
  quantity: string;
  balanceAfter: string;
  reference: string | null;
  note: string | null;
  occurredAt: Date;
}

export interface InventoryMovementSummary {
  movementCount: number;
  inboundQuantity: string;
  outboundQuantity: string;
  netQuantity: string;
}

export async function listCurrentBalancesReport(
  repo: InventoryReportRepository,
  organizationId: string,
  query: BalanceReportQuery,
): Promise<PaginatedResult<InventoryBalanceReportItem>> {
  await validateReportReferences(repo, organizationId, query.productId, query.warehouseId);
  const where = {
    organizationId,
    productId: cleanOptional(query.productId),
    warehouseId: cleanOptional(query.warehouseId),
    includeZero: query.includeZero ?? true,
  };
  const [rows, total] = await Promise.all([
    repo.findBalances({ ...where, skip: query.skip, take: query.take, sortBy: query.sortBy, sortOrder: query.sortOrder }),
    repo.countBalances(where),
  ]);
  return paginated(rows.map(formatBalanceReportItem), total, query);
}

export async function listProductStockReport(
  repo: InventoryReportRepository,
  organizationId: string,
  query: GroupReportQuery,
): Promise<PaginatedResult<InventoryGroupReportItem>> {
  await validateReportReferences(repo, organizationId, query.productId, query.warehouseId);
  const result = await repo.groupBalancesByProduct({
    organizationId,
    productId: cleanOptional(query.productId),
    warehouseId: cleanOptional(query.warehouseId),
    includeZero: query.includeZero ?? true,
    skip: query.skip,
    take: query.take,
    sortBy: query.sortBy,
    sortOrder: query.sortOrder,
  });
  const items = result.items.map((row) => {
      const quantity = toDecimal(row.quantity);
      const reserved = toDecimal(row.reservedQuantity);
      return {
        id: row.productId,
        code: row.sku,
        name: row.name,
        status: row.status,
        quantity: formatDecimal(quantity),
        reservedQuantity: formatDecimal(reserved),
        availableQuantity: formatDecimal(quantity.minus(reserved)),
      } satisfies InventoryGroupReportItem;
    });
  return paginated(items, result.total, query);
}

export async function listWarehouseStockReport(
  repo: InventoryReportRepository,
  organizationId: string,
  query: GroupReportQuery,
): Promise<PaginatedResult<InventoryGroupReportItem>> {
  await validateReportReferences(repo, organizationId, query.productId, query.warehouseId);
  const result = await repo.groupBalancesByWarehouse({
    organizationId,
    productId: cleanOptional(query.productId),
    warehouseId: cleanOptional(query.warehouseId),
    includeZero: query.includeZero ?? true,
    skip: query.skip,
    take: query.take,
    sortBy: query.sortBy,
    sortOrder: query.sortOrder,
  });
  const items = result.items.map((row) => {
      const quantity = toDecimal(row.quantity);
      const reserved = toDecimal(row.reservedQuantity);
      return {
        id: row.warehouseId,
        code: row.code,
        name: row.name,
        isActive: row.isActive,
        quantity: formatDecimal(quantity),
        reservedQuantity: formatDecimal(reserved),
        availableQuantity: formatDecimal(quantity.minus(reserved)),
      } satisfies InventoryGroupReportItem;
    });
  return paginated(items, result.total, query);
}

export async function listStockMovementReport(
  repo: InventoryReportRepository,
  organizationId: string,
  query: MovementReportQuery,
): Promise<PaginatedResult<InventoryMovementReportItem>> {
  await validateReportReferences(repo, organizationId, query.productId, query.warehouseId);
  const where = {
    organizationId,
    productId: cleanOptional(query.productId),
    warehouseId: cleanOptional(query.warehouseId),
    type: query.type,
    direction: query.direction,
    range: query.range,
  };
  const [rows, total] = await Promise.all([
    repo.findMovements({ ...where, skip: query.skip, take: query.take, sortBy: query.sortBy, sortOrder: query.sortOrder }),
    repo.countMovements(where),
  ]);
  return paginated(rows.map(formatMovementReportItem), total, query);
}

export async function summarizeStockMovements(
  repo: InventoryReportRepository,
  organizationId: string,
  query: MovementSummaryQuery,
): Promise<InventoryMovementSummary> {
  await validateReportReferences(repo, organizationId, query.productId, query.warehouseId);
  const where = {
    organizationId,
    productId: cleanOptional(query.productId),
    warehouseId: cleanOptional(query.warehouseId),
    type: query.type,
    range: query.range,
  };
  const [all, inbound, outbound] = await Promise.all([
    repo.aggregateMovements({ ...where, direction: query.direction, range: query.range }),
    query.direction === "OUT"
      ? Promise.resolve({ count: 0, quantity: null })
      : repo.aggregateMovements({ ...where, direction: "IN", range: query.range }),
    query.direction === "IN"
      ? Promise.resolve({ count: 0, quantity: null })
      : repo.aggregateMovements({ ...where, direction: "OUT", range: query.range }),
  ]);
  const inboundQuantity = toDecimal(inbound.quantity ?? new Decimal(0));
  const outboundQuantity = toDecimal(outbound.quantity ?? new Decimal(0));
  return {
    movementCount: all.count,
    inboundQuantity: formatDecimal(inboundQuantity),
    outboundQuantity: formatDecimal(outboundQuantity),
    netQuantity: formatDecimal(inboundQuantity.minus(outboundQuantity)),
  };
}

export function formatBalanceReportItem(row: InventoryReportBalanceRow): InventoryBalanceReportItem {
  const quantity = toDecimal(row.quantity);
  const reserved = toDecimal(row.reservedQuantity);
  return {
    productId: row.productId,
    sku: row.product.sku,
    productName: row.product.name,
    productStatus: row.product.status,
    warehouseId: row.warehouseId,
    warehouseCode: row.warehouse.code,
    warehouseName: row.warehouse.name,
    quantity: formatDecimal(quantity),
    reservedQuantity: formatDecimal(reserved),
    availableQuantity: formatDecimal(quantity.minus(reserved)),
    updatedAt: row.updatedAt,
  };
}

function formatMovementReportItem(row: InventoryReportMovementRow): InventoryMovementReportItem {
  return {
    id: row.id,
    productId: row.productId,
    sku: row.product.sku,
    productName: row.product.name,
    warehouseId: row.warehouseId,
    warehouseCode: row.warehouse.code,
    warehouseName: row.warehouse.name,
    type: row.type,
    direction: row.direction,
    quantity: formatDecimal(row.quantity),
    balanceAfter: formatDecimal(row.balanceAfter),
    reference: row.reference,
    note: row.note,
    occurredAt: row.occurredAt,
  };
}

async function validateReportReferences(
  repo: InventoryReportRepository,
  organizationId: string,
  productId?: string,
  warehouseId?: string,
): Promise<void> {
  const [product, warehouse] = await Promise.all([
    productId ? repo.findProduct(organizationId, productId.trim()) : Promise.resolve(true),
    warehouseId ? repo.findWarehouse(organizationId, warehouseId.trim()) : Promise.resolve(true),
  ]);
  if (!product) throw new NotFoundError("Product not found in this organization.");
  if (!warehouse) throw new NotFoundError("Warehouse not found in this organization.");
}

function cleanOptional(value?: string): string | undefined {
  const cleaned = value?.trim();
  return cleaned || undefined;
}

function paginated<T>(
  items: T[],
  total: number,
  query: Pick<GroupReportQuery, "page" | "pageSize">,
): PaginatedResult<T> {
  const totalPages = total === 0 ? 0 : Math.ceil(total / query.pageSize);
  const meta: PaginationMeta = {
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages,
    hasNextPage: totalPages > 0 && query.page < totalPages,
    hasPreviousPage: totalPages > 0 && query.page > 1,
  };
  return { items, meta };
}

