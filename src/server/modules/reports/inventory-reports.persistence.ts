import type { StockMovementDirection, StockMovementType } from "../../../generated/prisma-client/enums.ts";
import type { Prisma } from "../../../generated/prisma-client/client.ts";
import type { UtcDateRange } from "./inventory-reports.schemas.ts";
import type {
  InventoryReportBalanceRow,
  InventoryReportMovementRow,
  InventoryReportRepository,
} from "./inventory-reports.service.ts";

type ReportFilters = {
  organizationId: string;
  productId?: string;
  warehouseId?: string;
  type?: StockMovementType;
  direction?: StockMovementDirection;
  range?: UtcDateRange;
};

async function getPrisma() {
  const { prisma } = await import("../../shared/database/prisma.ts");
  return prisma;
}

function balanceWhere(input: {
  organizationId: string;
  productId?: string;
  warehouseId?: string;
  includeZero: boolean;
}) {
  return {
    organizationId: input.organizationId,
    ...(input.productId ? { productId: input.productId } : {}),
    ...(input.warehouseId ? { warehouseId: input.warehouseId } : {}),
    ...(!input.includeZero ? { quantity: { gt: 0 } } : {}),
  };
}

function movementWhere(input: ReportFilters) {
  return {
    organizationId: input.organizationId,
    ...(input.productId ? { productId: input.productId } : {}),
    ...(input.warehouseId ? { warehouseId: input.warehouseId } : {}),
    ...(input.type ? { type: input.type } : {}),
    ...(input.direction ? { direction: input.direction } : {}),
    ...(input.range
      ? { occurredAt: { gte: input.range.start, lt: input.range.end } }
      : {}),
  };
}

export const inventoryReportRepository: InventoryReportRepository = {
  async findProduct(organizationId, productId) {
    const prisma = await getPrisma();
    return prisma.product.findFirst({
      where: { id: productId, organizationId },
      select: { id: true },
    });
  },

  async findWarehouse(organizationId, warehouseId) {
    const prisma = await getPrisma();
    return prisma.warehouse.findFirst({
      where: { id: warehouseId, organizationId },
      select: { id: true },
    });
  },

  async findBalances(input) {
    const prisma = await getPrisma();
    const orderBy: Prisma.InventoryBalanceOrderByWithRelationInput[] = [
      input.sortBy === "updatedAt"
        ? { updatedAt: input.sortOrder }
        : input.sortBy === "productId"
          ? { productId: input.sortOrder }
          : { warehouseId: input.sortOrder },
      { productId: "asc" },
      { warehouseId: "asc" },
    ];
    const rows = await prisma.inventoryBalance.findMany({
      where: balanceWhere(input),
      orderBy,
      skip: input.skip,
      take: input.take,
      include: {
        product: { select: { id: true, sku: true, name: true, status: true } },
        warehouse: { select: { id: true, code: true, name: true, isActive: true } },
      },
    });
    return rows as unknown as InventoryReportBalanceRow[];
  },

  async countBalances(input) {
    const prisma = await getPrisma();
    return prisma.inventoryBalance.count({ where: balanceWhere(input) });
  },

  async groupBalancesByProduct(input) {
    const prisma = await getPrisma();
    const where = {
      organizationId: input.organizationId,
      ...(input.productId ? { id: input.productId } : {}),
      ...(!input.includeZero
        ? {
            balances: {
              some: {
                organizationId: input.organizationId,
                ...(input.warehouseId ? { warehouseId: input.warehouseId } : {}),
                quantity: { gt: 0 },
              },
            },
          }
        : {}),
    };
    const orderBy: Prisma.ProductOrderByWithRelationInput[] = [
      input.sortBy === "sku"
        ? { sku: input.sortOrder }
        : input.sortBy === "productId"
          ? { id: input.sortOrder }
          : { name: input.sortOrder },
      { id: "asc" },
    ];
    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy,
        skip: input.skip,
        take: input.take,
        select: { id: true, sku: true, name: true, status: true },
      }),
      prisma.product.count({ where }),
    ]);
    const ids = products.map((product) => product.id);
    const grouped = ids.length === 0 ? [] : await prisma.inventoryBalance.groupBy({
      by: ["productId"],
      where: {
        organizationId: input.organizationId,
        productId: { in: ids },
        ...(input.warehouseId ? { warehouseId: input.warehouseId } : {}),
      },
      _sum: { quantity: true, reservedQuantity: true },
    });
    const groupedById = new Map(grouped.map((row) => [row.productId, row]));
    return {
      total,
      items: products.map((product) => {
        const row = groupedById.get(product.id);
        return {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          status: product.status,
          quantity: row?._sum.quantity ?? "0",
          reservedQuantity: row?._sum.reservedQuantity ?? "0",
        };
      }),
    };
  },

  async groupBalancesByWarehouse(input) {
    const prisma = await getPrisma();
    const where = {
      organizationId: input.organizationId,
      ...(input.warehouseId ? { id: input.warehouseId } : {}),
      ...(!input.includeZero
        ? {
            balances: {
              some: {
                organizationId: input.organizationId,
                ...(input.productId ? { productId: input.productId } : {}),
                quantity: { gt: 0 },
              },
            },
          }
        : {}),
    };
    const orderBy: Prisma.WarehouseOrderByWithRelationInput[] = [
      input.sortBy === "code"
        ? { code: input.sortOrder }
        : input.sortBy === "warehouseId"
          ? { id: input.sortOrder }
          : { name: input.sortOrder },
      { id: "asc" },
    ];
    const [warehouses, total] = await Promise.all([
      prisma.warehouse.findMany({
        where,
        orderBy,
        skip: input.skip,
        take: input.take,
        select: { id: true, code: true, name: true, isActive: true },
      }),
      prisma.warehouse.count({ where }),
    ]);
    const ids = warehouses.map((warehouse) => warehouse.id);
    const grouped = ids.length === 0 ? [] : await prisma.inventoryBalance.groupBy({
      by: ["warehouseId"],
      where: {
        organizationId: input.organizationId,
        warehouseId: { in: ids },
        ...(input.productId ? { productId: input.productId } : {}),
      },
      _sum: { quantity: true, reservedQuantity: true },
    });
    const groupedById = new Map(grouped.map((row) => [row.warehouseId, row]));
    return {
      total,
      items: warehouses.map((warehouse) => {
        const row = groupedById.get(warehouse.id);
        return {
          warehouseId: warehouse.id,
          code: warehouse.code,
          name: warehouse.name,
          isActive: warehouse.isActive,
          quantity: row?._sum.quantity ?? "0",
          reservedQuantity: row?._sum.reservedQuantity ?? "0",
        };
      }),
    };
  },

  async findMovements(input) {
    const prisma = await getPrisma();
    const orderBy: Prisma.StockMovementOrderByWithRelationInput[] = [
      input.sortBy === "occurredAt"
        ? { occurredAt: input.sortOrder }
        : input.sortBy === "quantity"
          ? { quantity: input.sortOrder }
          : input.sortBy === "productId"
            ? { productId: input.sortOrder }
            : { warehouseId: input.sortOrder },
      { id: "asc" },
    ];
    const rows = await prisma.stockMovement.findMany({
      where: movementWhere(input),
      orderBy,
      skip: input.skip,
      take: input.take,
      include: {
        product: { select: { id: true, sku: true, name: true } },
        warehouse: { select: { id: true, code: true, name: true } },
      },
    });
    return rows as unknown as InventoryReportMovementRow[];
  },

  async countMovements(input) {
    const prisma = await getPrisma();
    return prisma.stockMovement.count({ where: movementWhere(input) });
  },

  async aggregateMovements(input) {
    const prisma = await getPrisma();
    const result = await prisma.stockMovement.aggregate({
      where: movementWhere(input),
      _count: { _all: true },
      _sum: { quantity: true },
    });
    return { count: result._count._all, quantity: result._sum.quantity };
  },
};
