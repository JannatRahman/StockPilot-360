import { formatDecimal, toDecimal, type DecimalInput } from "./inventory.decimal.ts";

export interface LowStockProduct {
  id: string;
  sku: string;
  name: string;
  reorderLevel: DecimalInput;
}

export interface LowStockWarehouse {
  id: string;
  code: string;
  name: string;
}

export interface LowStockBalance {
  productId: string;
  warehouseId: string;
  quantity: DecimalInput;
  reservedQuantity: DecimalInput;
}

export interface LowStockRepository {
  listProducts(organizationId: string): Promise<LowStockProduct[]>;
  listWarehouses(organizationId: string): Promise<LowStockWarehouse[]>;
  listBalances(
    organizationId: string,
    productIds: string[],
    warehouseIds: string[],
  ): Promise<LowStockBalance[]>;
}

export interface LowStockItem {
  productId: string;
  sku: string;
  productName: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  availableQuantity: string;
  reorderLevel: string;
  suggestedReorderQuantity: string;
}

export async function listLowStock(
  repository: LowStockRepository,
  organizationId: string,
): Promise<LowStockItem[]> {
  const [products, warehouses] = await Promise.all([
    repository.listProducts(organizationId),
    repository.listWarehouses(organizationId),
  ]);
  if (products.length === 0 || warehouses.length === 0) return [];

  const balances = await repository.listBalances(
    organizationId,
    products.map((product) => product.id),
    warehouses.map((warehouse) => warehouse.id),
  );
  const balanceByLocation = new Map(
    balances.map((balance) => [
      `${balance.productId}:${balance.warehouseId}`,
      balance,
    ]),
  );

  const items: LowStockItem[] = [];
  for (const product of products) {
    const reorderLevel = toDecimal(product.reorderLevel);
    if (reorderLevel.lte(0)) continue;

    for (const warehouse of warehouses) {
      const balance = balanceByLocation.get(`${product.id}:${warehouse.id}`);
      const available = balance
        ? toDecimal(balance.quantity).minus(toDecimal(balance.reservedQuantity))
        : toDecimal("0");
      if (available.gte(reorderLevel)) continue;

      items.push({
        productId: product.id,
        sku: product.sku,
        productName: product.name,
        warehouseId: warehouse.id,
        warehouseCode: warehouse.code,
        warehouseName: warehouse.name,
        availableQuantity: formatDecimal(available),
        reorderLevel: formatDecimal(reorderLevel),
        suggestedReorderQuantity: formatDecimal(reorderLevel.minus(available)),
      });
    }
  }
  return items;
}

export const lowStockRepository: LowStockRepository = {
  async listProducts(organizationId) {
    const { prisma } = await import("../../shared/database/prisma.ts");
    return prisma.product.findMany({
      where: { organizationId, status: "ACTIVE", reorderLevel: { gt: 0 } },
      orderBy: [{ sku: "asc" }, { id: "asc" }],
      select: { id: true, sku: true, name: true, reorderLevel: true },
    });
  },
  async listWarehouses(organizationId) {
    const { prisma } = await import("../../shared/database/prisma.ts");
    return prisma.warehouse.findMany({
      where: { organizationId, isActive: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, code: true, name: true },
    });
  },
  async listBalances(organizationId, productIds, warehouseIds) {
    if (productIds.length === 0 || warehouseIds.length === 0) return [];
    const { prisma } = await import("../../shared/database/prisma.ts");
    return prisma.inventoryBalance.findMany({
      where: {
        organizationId,
        productId: { in: productIds },
        warehouseId: { in: warehouseIds },
      },
      select: { productId: true, warehouseId: true, quantity: true, reservedQuantity: true },
    });
  },
};

export function getLowStock(organizationId: string): Promise<LowStockItem[]> {
  return listLowStock(lowStockRepository, organizationId);
}
