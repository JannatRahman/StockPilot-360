import type { SalesOrderStatus } from "../../../generated/prisma/enums.ts";
import type { Decimal } from "../../../generated/prisma/internal/prismaNamespace.ts";
import type { Prisma } from "../../../generated/prisma/client.ts";
import type { TransactionClient } from "../../shared/transactions/index.ts";
import type { AuditLogWriter } from "../audit/audit.service.ts";
import { createPrismaReservationTx, type ReservationTx } from "../reservations/reservations.persistence.ts";
import { formatDecimal, toDecimal } from "../inventory/inventory.decimal.ts";

export interface SalesOrderItemRecord {
  id: string;
  organizationId: string;
  salesOrderId: string;
  productId: string;
  reservationId: string | null;
  quantity: Decimal;
  unitPrice: Decimal;
  pickedQty?: Decimal;
  createdAt: Date;
  updatedAt: Date;
  product?: { id: string; sku: string; name: string };
  reservation?: {
    id: string;
    status: "ACTIVE" | "RELEASED" | "CONSUMED";
    quantity: Decimal;
  } | null;
}

export interface SalesOrderRecord {
  id: string;
  organizationId: string;
  customerId: string;
  warehouseId: string;
  orderNumber: string;
  status: SalesOrderStatus;
  confirmedAt: Date | null;
  cancelledAt: Date | null;
  fulfilledAt: Date | null;
  note: string | null;
  createdByUserId: string | null;
  idempotencyKey: string | null;
  createdAt: Date;
  updatedAt: Date;
  customer?: { id: string; name: string; email: string | null };
  warehouse?: { id: string; code: string; name: string };
  items: SalesOrderItemRecord[];
}

export interface NormalizedSalesOrderItem {
  productId: string;
  quantity: Decimal;
  unitPrice: Decimal;
}

export interface CreateSalesOrderRecordInput {
  organizationId: string;
  customerId: string;
  warehouseId: string;
  orderNumber: string;
  note: string | null;
  createdByUserId: string;
  idempotencyKey: string | null;
  items: NormalizedSalesOrderItem[];
}

export interface SalesOrderTx extends AuditLogWriter {
  readonly reservationTx: ReservationTx;
  findCustomer(organizationId: string, customerId: string): Promise<{ id: string; isActive: boolean } | null>;
  findProduct(organizationId: string, productId: string): Promise<{ id: string; status: string } | null>;
  findWarehouse(organizationId: string, warehouseId: string): Promise<{ id: string; isActive: boolean } | null>;
  findSalesOrder(organizationId: string, salesOrderId: string): Promise<SalesOrderRecord | null>;
  lockSalesOrder(organizationId: string, salesOrderId: string): Promise<SalesOrderRecord | null>;
  findSalesOrderByNumber(organizationId: string, orderNumber: string): Promise<SalesOrderRecord | null>;
  findSalesOrderByIdempotencyKey(organizationId: string, idempotencyKey: string): Promise<SalesOrderRecord | null>;
  createSalesOrder(input: CreateSalesOrderRecordInput): Promise<SalesOrderRecord>;
  updateSalesOrder(
    organizationId: string,
    salesOrderId: string,
    data: Partial<Pick<SalesOrderRecord, "customerId" | "warehouseId" | "note" | "status" | "confirmedAt" | "cancelledAt" | "fulfilledAt">>,
  ): Promise<SalesOrderRecord>;
  replaceSalesOrderItems(
    organizationId: string,
    salesOrderId: string,
    items: NormalizedSalesOrderItem[],
  ): Promise<void>;
  attachReservation(
    organizationId: string,
    salesOrderId: string,
    itemId: string,
    reservationId: string,
  ): Promise<void>;
}

export interface SalesOrderRunner {
  runTransaction<T>(fn: (tx: SalesOrderTx) => Promise<T>): Promise<T>;
  findSalesOrderByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<SalesOrderRecord | null>;
}

export interface SalesOrderReadRepository {
  findMany(args: {
    where: Record<string, unknown>;
    orderBy: [{ createdAt: "desc" }, { id: "desc" }];
    skip: number;
    take: number;
    include: typeof salesOrderInclude;
  }): Promise<SalesOrderRecord[]>;
  count(args: { where: Record<string, unknown> }): Promise<number>;
  findFirst(args: {
    where: { id: string; organizationId: string };
    include: typeof salesOrderInclude;
  }): Promise<SalesOrderRecord | null>;
}

export const salesOrderInclude = {
  customer: { select: { id: true, name: true, email: true } },
  warehouse: { select: { id: true, code: true, name: true } },
  items: {
    orderBy: { id: "asc" as const },
    include: {
      product: { select: { id: true, sku: true, name: true } },
      reservation: { select: { id: true, status: true, quantity: true } },
    },
  },
} as const;

function mapOrder(row: unknown): SalesOrderRecord {
  const value = row as SalesOrderRecord & {
    items: Array<SalesOrderItemRecord & { quantity: Decimal | string; unitPrice: Decimal | string; reservation?: { quantity: Decimal | string } | null }>;
  };
  return {
    ...value,
    items: value.items.map((item) => ({
      ...item,
      quantity: toDecimal(item.quantity),
      unitPrice: toDecimal(item.unitPrice),
      reservation: item.reservation
        ? { ...item.reservation, quantity: toDecimal(item.reservation.quantity) }
        : item.reservation,
    })),
  };
}

export function createPrismaSalesOrderTx(tx: TransactionClient): SalesOrderTx {
  return {
    reservationTx: createPrismaReservationTx(tx),
    auditLog: {
      create(args) {
        return tx.auditLog.create({
          data: {
            organizationId: args.data.organizationId,
            actorUserId: args.data.actorUserId,
            action: args.data.action,
            entityType: args.data.entityType,
            entityId: args.data.entityId,
            ...(args.data.metadata !== undefined
              ? { metadata: args.data.metadata as Prisma.InputJsonValue }
              : {}),
          },
        });
      },
    },
    async findCustomer(organizationId, customerId) {
      return tx.customer.findFirst({
        where: { id: customerId, organizationId },
        select: { id: true, isActive: true },
      });
    },
    async findProduct(organizationId, productId) {
      return tx.product.findFirst({
        where: { id: productId, organizationId },
        select: { id: true, status: true },
      });
    },
    async findWarehouse(organizationId, warehouseId) {
      return tx.warehouse.findFirst({
        where: { id: warehouseId, organizationId },
        select: { id: true, isActive: true },
      });
    },
    async findSalesOrder(organizationId, salesOrderId) {
      const row = await tx.salesOrder.findFirst({
        where: { id: salesOrderId, organizationId },
        include: salesOrderInclude,
      });
      return row ? mapOrder(row) : null;
    },
    async lockSalesOrder(organizationId, salesOrderId) {
      const rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "SalesOrder"
        WHERE "organizationId" = ${organizationId} AND "id" = ${salesOrderId}
        FOR UPDATE
      `;
      if (!rows[0]) return null;
      return this.findSalesOrder(organizationId, salesOrderId);
    },
    async findSalesOrderByNumber(organizationId, orderNumber) {
      const row = await tx.salesOrder.findFirst({
        where: { organizationId, orderNumber },
        include: salesOrderInclude,
      });
      return row ? mapOrder(row) : null;
    },
    async findSalesOrderByIdempotencyKey(organizationId, idempotencyKey) {
      const row = await tx.salesOrder.findFirst({
        where: { organizationId, idempotencyKey },
        include: salesOrderInclude,
      });
      return row ? mapOrder(row) : null;
    },
    async createSalesOrder(input) {
      const row = await tx.salesOrder.create({
        data: {
          organizationId: input.organizationId,
          customerId: input.customerId,
          warehouseId: input.warehouseId,
          orderNumber: input.orderNumber,
          note: input.note,
          createdByUserId: input.createdByUserId,
          idempotencyKey: input.idempotencyKey,
          items: {
            create: input.items.map((item) => ({
              organizationId: input.organizationId,
              productId: item.productId,
              quantity: formatDecimal(item.quantity),
              unitPrice: formatDecimal(item.unitPrice),
            })),
          },
        },
        include: salesOrderInclude,
      });
      return mapOrder(row);
    },
    async updateSalesOrder(organizationId, salesOrderId, data) {
      const row = await tx.salesOrder.update({
        where: { organizationId_id: { organizationId, id: salesOrderId } },
        data,
        include: salesOrderInclude,
      });
      return mapOrder(row);
    },
    async replaceSalesOrderItems(organizationId, salesOrderId, items) {
      await tx.salesOrderItem.deleteMany({ where: { organizationId, salesOrderId } });
      await tx.salesOrderItem.createMany({
        data: items.map((item) => ({
          organizationId,
          salesOrderId,
          productId: item.productId,
          quantity: formatDecimal(item.quantity),
          unitPrice: formatDecimal(item.unitPrice),
        })),
      });
    },
    async attachReservation(organizationId, salesOrderId, itemId, reservationId) {
      const result = await tx.salesOrderItem.updateMany({
        where: { organizationId, salesOrderId, id: itemId },
        data: { reservationId },
      });
      if (result.count !== 1) throw new Error("Failed to associate reservation with sales order item.");
    },
  };
}

export async function createPrismaSalesOrderRunner(): Promise<SalesOrderRunner> {
  const [{ prisma }, { runInTransaction }] = await Promise.all([
    import("../../shared/database/prisma.ts"),
    import("../../shared/transactions/index.ts"),
  ]);
  return {
    runTransaction(fn) {
      return runInTransaction((tx) => fn(createPrismaSalesOrderTx(tx)), { maxRetries: 2 });
    },
    async findSalesOrderByIdempotencyKey(organizationId, idempotencyKey) {
      const row = await prisma.salesOrder.findFirst({
        where: { organizationId, idempotencyKey },
        include: salesOrderInclude,
      });
      return row ? mapOrder(row) : null;
    },
  };
}

export async function getPrismaSalesOrderReadRepository(): Promise<SalesOrderReadRepository> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  return prisma.salesOrder as unknown as SalesOrderReadRepository;
}
