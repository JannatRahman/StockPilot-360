import type { SalesOrderStatus } from "../../../generated/prisma/enums.ts";
import { Decimal } from "../../../generated/prisma/internal/prismaNamespace.ts";
import { PERMISSIONS } from "../../../lib/permissions.ts";
import type { PaginatedResult, PaginationParams } from "../../../types/api.ts";
import type { TenantContext } from "../../../types/auth.ts";
import { assertPermission } from "../../middleware/authorize.ts";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../shared/errors/app-error.ts";
import { createPaginatedResult } from "../../shared/utils/pagination.ts";
import { recordAuditLog } from "../audit/audit.service.ts";
import {
  formatDecimal,
  parsePositiveQuantity,
  toDecimal,
  type DecimalInput,
} from "../inventory/inventory.decimal.ts";
import { normalizeIdempotencyKey } from "../inventory/inventory.schemas.ts";
import {
  consumeReservationWithRunner,
  createReservationWithRunner,
  releaseReservationWithRunner,
} from "../reservations/reservations.service.ts";
import type { ReservationRunner } from "../reservations/reservations.persistence.ts";
import {
  createPrismaSalesOrderRunner,
  getPrismaSalesOrderReadRepository,
  salesOrderInclude,
  type CreateSalesOrderRecordInput,
  type NormalizedSalesOrderItem,
  type SalesOrderItemRecord,
  type SalesOrderReadRepository,
  type SalesOrderRecord,
  type SalesOrderRunner,
  type SalesOrderTx,
} from "./sales.persistence.ts";

export interface SalesOrderItemInput {
  productId: string;
  quantity: DecimalInput;
  unitPrice: DecimalInput;
}

export interface CreateSalesOrderInput {
  customerId: string;
  warehouseId: string;
  orderNumber: string;
  note?: string | null;
  idempotencyKey?: string | null;
  items: SalesOrderItemInput[];
}

export interface UpdateSalesOrderInput {
  customerId?: string;
  warehouseId?: string;
  note?: string | null;
  items?: SalesOrderItemInput[];
}

export interface SalesOrderListQuery extends PaginationParams {
  status?: SalesOrderStatus;
  customerId?: string;
  warehouseId?: string;
  search?: string;
}

export interface SalesOrderItemDto {
  id: string;
  productId: string;
  reservationId: string | null;
  quantity: string;
  unitPrice: string;
  pickedQty: string;
  product?: { id: string; sku: string; name: string };
  reservation?: { id: string; status: "ACTIVE" | "RELEASED" | "CONSUMED"; quantity: string } | null;
}

export interface SalesOrderDto {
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
  items: SalesOrderItemDto[];
  customer?: { id: string; name: string; email: string | null };
  warehouse?: { id: string; code: string; name: string };
}

export interface SalesOrderMutationResult {
  replayed: boolean;
  salesOrder: SalesOrderDto;
}

export interface SalesOrderFulfillmentResult extends SalesOrderMutationResult {
  movements: Array<{
    id: string;
    productId: string;
    warehouseId: string;
    quantity: string;
    balanceAfter: string;
  }>;
}

export function formatSalesOrderItemDto(item: SalesOrderItemRecord): SalesOrderItemDto {
  return {
    id: item.id,
    productId: item.productId,
    reservationId: item.reservationId,
    quantity: formatDecimal(item.quantity),
    unitPrice: formatDecimal(item.unitPrice),
    pickedQty: formatDecimal(item.pickedQty ?? "0"),
    ...(item.product ? { product: item.product } : {}),
    ...(item.reservation !== undefined
      ? {
          reservation: item.reservation
            ? { ...item.reservation, quantity: formatDecimal(item.reservation.quantity) }
            : null,
        }
      : {}),
  };
}

export function formatSalesOrderDto(order: SalesOrderRecord): SalesOrderDto {
  return {
    id: order.id,
    organizationId: order.organizationId,
    customerId: order.customerId,
    warehouseId: order.warehouseId,
    orderNumber: order.orderNumber,
    status: order.status,
    confirmedAt: order.confirmedAt,
    cancelledAt: order.cancelledAt,
    fulfilledAt: order.fulfilledAt,
    note: order.note,
    createdByUserId: order.createdByUserId,
    idempotencyKey: order.idempotencyKey,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    items: order.items.map(formatSalesOrderItemDto),
    ...(order.customer ? { customer: order.customer } : {}),
    ...(order.warehouse ? { warehouse: order.warehouse } : {}),
  };
}

function requireIdentifier(value: string, field: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) {
    throw new ValidationError(`Invalid ${field}.`, [
      { field, message: `${field} is required and must be at most 64 characters.`, code: "INVALID_IDENTIFIER" },
    ]);
  }
  return trimmed;
}

function normalizeOptionalText(value?: string | null): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed || null;
}

function parseUnitPrice(input: DecimalInput, field: string): Decimal {
  const raw = input instanceof Decimal ? input.toString() : String(input).trim();
  if (!/^\d{1,14}(?:\.\d{1,4})?$/.test(raw)) {
    throw new ValidationError("Invalid unit price.", [
      { field, message: "unitPrice must be a non-negative decimal with up to 4 decimal places.", code: "INVALID_DECIMAL_FORMAT" },
    ]);
  }
  const value = new Decimal(raw);
  if (!value.isFinite() || value.lt(0)) {
    throw new ValidationError("Invalid unit price.", [
      { field, message: "unitPrice cannot be negative.", code: "INVALID_PRICE" },
    ]);
  }
  return value;
}

function normalizeItems(items: SalesOrderItemInput[]): NormalizedSalesOrderItem[] {
  if (!items.length) {
    throw new ValidationError("Sales order must contain at least one item.", [
      { field: "items", message: "At least one item is required.", code: "EMPTY_ITEMS" },
    ]);
  }
  const seen = new Set<string>();
  return items.map((item, index) => {
    const productId = requireIdentifier(item.productId, `items.${index}.productId`);
    if (seen.has(productId)) {
      throw new ValidationError("Duplicate product in sales order.", [
        { field: `items.${index}.productId`, message: "Each product may appear only once per sales order.", code: "DUPLICATE_ITEM" },
      ]);
    }
    seen.add(productId);
    return {
      productId,
      quantity: parsePositiveQuantity(item.quantity, `items.${index}.quantity`),
      unitPrice: parseUnitPrice(item.unitPrice, `items.${index}.unitPrice`),
    };
  });
}

function normalizeOrderInput(
  organizationId: string,
  actorUserId: string,
  input: CreateSalesOrderInput,
): CreateSalesOrderRecordInput {
  const orderNumber = input.orderNumber.trim();
  if (!orderNumber || orderNumber.length > 64) {
    throw new ValidationError("Invalid order number.", [
      { field: "orderNumber", message: "Order number is required and must be at most 64 characters.", code: "INVALID_ORDER_NUMBER" },
    ]);
  }
  return {
    organizationId,
    customerId: requireIdentifier(input.customerId, "customerId"),
    warehouseId: requireIdentifier(input.warehouseId, "warehouseId"),
    orderNumber,
    note: normalizeOptionalText(input.note),
    createdByUserId: actorUserId,
    idempotencyKey: normalizeIdempotencyKey(input.idempotencyKey) ?? null,
    items: normalizeItems(input.items),
  };
}

function sameOrderParameters(existing: SalesOrderRecord, expected: CreateSalesOrderRecordInput): boolean {
  if (
    existing.customerId !== expected.customerId ||
    existing.warehouseId !== expected.warehouseId ||
    existing.orderNumber !== expected.orderNumber ||
    existing.note !== expected.note ||
    existing.items.length !== expected.items.length
  ) return false;

  const byProduct = new Map(existing.items.map((item) => [item.productId, item]));
  return expected.items.every((item) => {
    const old = byProduct.get(item.productId);
    return Boolean(old && toDecimal(old.quantity).eq(item.quantity) && toDecimal(old.unitPrice).eq(item.unitPrice));
  });
}

function idempotencyViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as { code?: unknown; meta?: { target?: unknown; driverAdapterError?: { cause?: { constraint?: unknown } } }; message?: unknown };
  if (candidate.code !== "P2002") return false;
  if (Array.isArray(candidate.meta?.target)) return candidate.meta.target.includes("idempotencyKey");
  const constraint = candidate.meta?.driverAdapterError?.cause?.constraint;
  if (typeof constraint === "string") return constraint.includes("idempotencyKey");
  return typeof candidate.message === "string" && candidate.message.includes("idempotencyKey");
}

async function validateOrderReferences(
  tx: SalesOrderTx,
  organizationId: string,
  customerId: string,
  warehouseId: string,
  items: NormalizedSalesOrderItem[],
): Promise<void> {
  const customer = await tx.findCustomer(organizationId, customerId);
  if (!customer) throw new NotFoundError("Customer not found in this organization.");
  if (!customer.isActive) throw new ConflictError("Customer must be active for a sales order.");
  const warehouse = await tx.findWarehouse(organizationId, warehouseId);
  if (!warehouse) throw new NotFoundError("Warehouse not found in this organization.");
  if (!warehouse.isActive) throw new ConflictError("Warehouse must be active.");
  for (const item of items) {
    const product = await tx.findProduct(organizationId, item.productId);
    if (!product) throw new NotFoundError(`Product ${item.productId} not found in this organization.`);
    if (product.status !== "ACTIVE") throw new ConflictError("Only active products can be added to a sales order.");
  }
}

export async function createSalesOrderWithRunner(
  runner: SalesOrderRunner,
  organizationId: string,
  actorUserId: string,
  input: CreateSalesOrderInput,
): Promise<SalesOrderMutationResult> {
  const normalized = normalizeOrderInput(organizationId, actorUserId, input);
  try {
    return await runner.runTransaction(async (tx) => {
      if (normalized.idempotencyKey) {
        const existing = await tx.findSalesOrderByIdempotencyKey(organizationId, normalized.idempotencyKey);
        if (existing) {
          if (!sameOrderParameters(existing, normalized)) {
            throw new ConflictError("Idempotency-Key was already used with different sales order parameters.");
          }
          return { replayed: true, salesOrder: formatSalesOrderDto(existing) };
        }
      }
      await validateOrderReferences(tx, organizationId, normalized.customerId, normalized.warehouseId, normalized.items);
      if (await tx.findSalesOrderByNumber(organizationId, normalized.orderNumber)) {
        throw new ConflictError("A sales order with this orderNumber already exists.");
      }
      const order = await tx.createSalesOrder(normalized);
      await recordAuditLog(tx, {
        organizationId,
        actorUserId,
        action: "sales.order.created",
        entityType: "SalesOrder",
        entityId: order.id,
        metadata: { orderNumber: order.orderNumber, customerId: order.customerId, warehouseId: order.warehouseId, itemCount: order.items.length, idempotencyKey: normalized.idempotencyKey },
      });
      return { replayed: false, salesOrder: formatSalesOrderDto(order) };
    });
  } catch (error) {
    if (normalized.idempotencyKey && idempotencyViolation(error)) {
      const existing = await runner.findSalesOrderByIdempotencyKey(organizationId, normalized.idempotencyKey);
      if (existing) {
        if (!sameOrderParameters(existing, normalized)) {
          throw new ConflictError("Idempotency-Key was already used with different sales order parameters.");
        }
        return { replayed: true, salesOrder: formatSalesOrderDto(existing) };
      }
    }
    throw error;
  }
}

export async function updateSalesOrderWithRunner(
  runner: SalesOrderRunner,
  organizationId: string,
  actorUserId: string,
  salesOrderId: string,
  input: UpdateSalesOrderInput,
): Promise<SalesOrderDto> {
  const id = requireIdentifier(salesOrderId, "salesOrderId");
  return runner.runTransaction(async (tx) => {
    const order = await tx.lockSalesOrder(organizationId, id);
    if (!order) throw new NotFoundError("Sales order not found in this organization.");
    if (order.status !== "DRAFT") throw new ConflictError(`Only DRAFT sales orders can be updated (current status: ${order.status}).`);

    const customerId = input.customerId === undefined ? order.customerId : requireIdentifier(input.customerId, "customerId");
    const warehouseId = input.warehouseId === undefined ? order.warehouseId : requireIdentifier(input.warehouseId, "warehouseId");
    const items = input.items === undefined ? order.items.map((item) => ({ productId: item.productId, quantity: item.quantity, unitPrice: item.unitPrice })) : normalizeItems(input.items);
    await validateOrderReferences(tx, organizationId, customerId, warehouseId, items);

    const data: { customerId?: string; warehouseId?: string; note?: string | null } = {};
    if (input.customerId !== undefined) data.customerId = customerId;
    if (input.warehouseId !== undefined) data.warehouseId = warehouseId;
    if (input.note !== undefined) data.note = normalizeOptionalText(input.note);
    const changesItems = input.items !== undefined;
    if (Object.keys(data).length === 0 && !changesItems) throw new BadRequestError("At least one field must be provided to update.");
    if (Object.keys(data).length > 0) await tx.updateSalesOrder(organizationId, id, data);
    if (changesItems) await tx.replaceSalesOrderItems(organizationId, id, items);
    const updated = await tx.findSalesOrder(organizationId, id);
    if (!updated) throw new Error("Updated sales order could not be read in the transaction.");
    await recordAuditLog(tx, {
      organizationId,
      actorUserId,
      action: "sales.order.updated",
      entityType: "SalesOrder",
      entityId: id,
      metadata: { changedFields: [...Object.keys(data), ...(changesItems ? ["items"] : [])] },
    });
    return formatSalesOrderDto(updated);
  });
}

function createBoundReservationRunner(reservationTx: SalesOrderTx["reservationTx"]): ReservationRunner {
  return {
    runTransaction: (fn) => fn(reservationTx),
    findReservationByCreateIdempotencyKey: (orgId, key) => reservationTx.findReservationByCreateIdempotencyKey(orgId, key),
    findReservationByReleaseIdempotencyKey: (orgId, key) => reservationTx.findReservationByReleaseIdempotencyKey(orgId, key),
    findReservationByConsumeIdempotencyKey: (orgId, key) => reservationTx.findReservationByConsumeIdempotencyKey(orgId, key),
    findBalance: (orgId, productId, warehouseId) => reservationTx.findBalance(orgId, productId, warehouseId),
  };
}

function reservationKey(orderId: string, itemId: string, action: "reserve" | "release" | "consume"): string {
  return `sales-order:${orderId}:item:${itemId}:${action}`;
}

async function assertMatchingActiveReservation(
  tx: SalesOrderTx,
  organizationId: string,
  order: SalesOrderRecord,
  item: SalesOrderItemRecord,
): Promise<void> {
  if (!item.reservationId) throw new ConflictError(`Sales order item ${item.id} has no stock reservation.`);
  const reservation = await tx.reservationTx.lockReservationById(organizationId, item.reservationId);
  if (!reservation) throw new ConflictError(`Reservation for sales order item ${item.id} was not found in this organization.`);
  if (
    reservation.productId !== item.productId ||
    reservation.warehouseId !== order.warehouseId ||
    !toDecimal(reservation.quantity).eq(item.quantity)
  ) throw new ConflictError(`Reservation for sales order item ${item.id} does not match its product, warehouse, and quantity.`);
  if (reservation.status !== "ACTIVE") throw new ConflictError(`Reservation for sales order item ${item.id} is ${reservation.status}.`);
}

export async function confirmSalesOrderWithRunner(
  runner: SalesOrderRunner,
  organizationId: string,
  actorUserId: string,
  salesOrderId: string,
): Promise<SalesOrderMutationResult> {
  const id = requireIdentifier(salesOrderId, "salesOrderId");
  return runner.runTransaction(async (tx) => {
    const order = await tx.lockSalesOrder(organizationId, id);
    if (!order) throw new NotFoundError("Sales order not found in this organization.");
    if (order.status === "CONFIRMED") return { replayed: true, salesOrder: formatSalesOrderDto(order) };
    if (order.status !== "DRAFT") throw new ConflictError(`Cannot confirm sales order with status ${order.status}.`);
    if (!order.items.length) throw new ConflictError("Sales order must have at least one item before confirmation.");
    await validateOrderReferences(
      tx,
      organizationId,
      order.customerId,
      order.warehouseId,
      order.items.map((item) => ({ productId: item.productId, quantity: item.quantity, unitPrice: item.unitPrice })),
    );
    const reservationRunner = createBoundReservationRunner(tx.reservationTx);
    for (const item of order.items) {
      if (item.reservationId) throw new ConflictError("Draft sales order item already has a reservation.");
      const reserved = await createReservationWithRunner(reservationRunner, organizationId, actorUserId, {
        productId: item.productId,
        warehouseId: order.warehouseId,
        quantity: formatDecimal(item.quantity),
        reference: `sales-order:${order.orderNumber}`,
        note: order.note,
        idempotencyKey: reservationKey(order.id, item.id, "reserve"),
      });
      const reservation = reserved.reservation;
      if (
        reservation.status !== "ACTIVE" ||
        reservation.productId !== item.productId ||
        reservation.warehouseId !== order.warehouseId ||
        !toDecimal(reservation.quantity).eq(item.quantity)
      ) throw new ConflictError("Created reservation does not match the sales order item.");
      await tx.attachReservation(organizationId, order.id, item.id, reservation.id);
    }
    const confirmedAt = new Date();
    const updated = await tx.updateSalesOrder(organizationId, id, { status: "CONFIRMED", confirmedAt });
    await recordAuditLog(tx, {
      organizationId,
      actorUserId,
      action: "sales.order.confirmed",
      entityType: "SalesOrder",
      entityId: id,
      metadata: { orderNumber: order.orderNumber, itemCount: order.items.length, confirmedAt: confirmedAt.toISOString() },
    });
    return { replayed: false, salesOrder: formatSalesOrderDto(updated) };
  });
}

export async function cancelSalesOrderWithRunner(
  runner: SalesOrderRunner,
  organizationId: string,
  actorUserId: string,
  salesOrderId: string,
): Promise<SalesOrderMutationResult> {
  const id = requireIdentifier(salesOrderId, "salesOrderId");
  return runner.runTransaction(async (tx) => {
    const order = await tx.lockSalesOrder(organizationId, id);
    if (!order) throw new NotFoundError("Sales order not found in this organization.");
    if (order.status === "CANCELLED") return { replayed: true, salesOrder: formatSalesOrderDto(order) };
    if (order.status !== "DRAFT" && order.status !== "CONFIRMED") {
      throw new ConflictError(`Cannot cancel sales order with status ${order.status}.`);
    }
    if (order.status === "CONFIRMED") {
      const reservationRunner = createBoundReservationRunner(tx.reservationTx);
      for (const item of order.items) {
        await assertMatchingActiveReservation(tx, organizationId, order, item);
        await releaseReservationWithRunner(reservationRunner, organizationId, actorUserId, item.reservationId!, {
          idempotencyKey: reservationKey(order.id, item.id, "release"),
        });
      }
    }
    const cancelledAt = new Date();
    const updated = await tx.updateSalesOrder(organizationId, id, { status: "CANCELLED", cancelledAt });
    await recordAuditLog(tx, {
      organizationId,
      actorUserId,
      action: "sales.order.cancelled",
      entityType: "SalesOrder",
      entityId: id,
      metadata: { orderNumber: order.orderNumber, previousStatus: order.status },
    });
    return { replayed: false, salesOrder: formatSalesOrderDto(updated) };
  });
}

export async function fulfillSalesOrderWithRunner(
  runner: SalesOrderRunner,
  organizationId: string,
  actorUserId: string,
  salesOrderId: string,
): Promise<SalesOrderFulfillmentResult> {
  const id = requireIdentifier(salesOrderId, "salesOrderId");
  return runner.runTransaction(async (tx) => {
    const order = await tx.lockSalesOrder(organizationId, id);
    if (!order) throw new NotFoundError("Sales order not found in this organization.");
    if (order.status === "FULFILLED") {
      return { replayed: true, salesOrder: formatSalesOrderDto(order), movements: [] };
    }
    if (order.status !== "CONFIRMED") throw new ConflictError(`Cannot fulfill sales order with status ${order.status}.`);
    if (!order.items.length) throw new ConflictError("Sales order has no items to fulfill.");
    const reservationRunner = createBoundReservationRunner(tx.reservationTx);
    const movements: SalesOrderFulfillmentResult["movements"] = [];
    for (const item of order.items) {
      await assertMatchingActiveReservation(tx, organizationId, order, item);
      const consumed = await consumeReservationWithRunner(
        reservationRunner,
        organizationId,
        actorUserId,
        item.reservationId!,
        { idempotencyKey: reservationKey(order.id, item.id, "consume") },
      );
      if (!consumed.movement || consumed.movement.type !== "OUTBOUND") {
        throw new ConflictError("Reservation consumption did not produce an OUTBOUND stock movement.");
      }
      movements.push({
        id: consumed.movement.id,
        productId: consumed.movement.productId,
        warehouseId: consumed.movement.warehouseId,
        quantity: consumed.movement.quantity,
        balanceAfter: consumed.movement.balanceAfter,
      });
    }
    const fulfilledAt = new Date();
    const updated = await tx.updateSalesOrder(organizationId, id, { status: "FULFILLED", fulfilledAt });
    await recordAuditLog(tx, {
      organizationId,
      actorUserId,
      action: "sales.order.fulfilled",
      entityType: "SalesOrder",
      entityId: id,
      metadata: { orderNumber: order.orderNumber, movementIds: movements.map((movement) => movement.id) },
    });
    return { replayed: false, salesOrder: formatSalesOrderDto(updated), movements };
  });
}

export async function listSalesOrdersWithRepo(
  repo: SalesOrderReadRepository,
  organizationId: string,
  query: SalesOrderListQuery,
): Promise<PaginatedResult<SalesOrderDto>> {
  const search = query.search?.trim();
  const where = {
    organizationId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.customerId ? { customerId: query.customerId.trim() } : {}),
    ...(query.warehouseId ? { warehouseId: query.warehouseId.trim() } : {}),
    ...(search
      ? {
          OR: [
            { orderNumber: { contains: search, mode: "insensitive" as const } },
            { customer: { name: { contains: search, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    repo.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: query.skip, take: query.take, include: salesOrderInclude }),
    repo.count({ where }),
  ]);
  return createPaginatedResult(items.map(formatSalesOrderDto), total, query);
}

export async function getSalesOrderWithRepo(
  repo: SalesOrderReadRepository,
  organizationId: string,
  salesOrderId: string,
): Promise<SalesOrderDto> {
  const id = requireIdentifier(salesOrderId, "salesOrderId");
  const order = await repo.findFirst({ where: { id, organizationId }, include: salesOrderInclude });
  if (!order) throw new NotFoundError("Sales order not found in this organization.");
  return formatSalesOrderDto(order);
}

async function getReadRepo(): Promise<SalesOrderReadRepository> {
  return getPrismaSalesOrderReadRepository();
}

export async function createSalesOrder(
  organizationId: string,
  actorUserId: string,
  input: CreateSalesOrderInput,
): Promise<SalesOrderMutationResult> {
  return createSalesOrderWithRunner(await createPrismaSalesOrderRunner(), organizationId, actorUserId, input);
}

export async function updateSalesOrder(
  organizationId: string,
  actorUserId: string,
  salesOrderId: string,
  input: UpdateSalesOrderInput,
): Promise<SalesOrderDto> {
  const runner = await createPrismaSalesOrderRunner();
  await updateSalesOrderWithRunner(runner, organizationId, actorUserId, salesOrderId, input);
  return getSalesOrder(organizationId, salesOrderId);
}

export async function confirmSalesOrder(organizationId: string, actorUserId: string, id: string) {
  return confirmSalesOrderWithRunner(await createPrismaSalesOrderRunner(), organizationId, actorUserId, id);
}

export async function cancelSalesOrder(organizationId: string, actorUserId: string, id: string) {
  return cancelSalesOrderWithRunner(await createPrismaSalesOrderRunner(), organizationId, actorUserId, id);
}

export async function fulfillSalesOrder(organizationId: string, actorUserId: string, id: string) {
  return fulfillSalesOrderWithRunner(await createPrismaSalesOrderRunner(), organizationId, actorUserId, id);
}

export async function listSalesOrders(organizationId: string, query: SalesOrderListQuery) {
  return listSalesOrdersWithRepo(await getReadRepo(), organizationId, query);
}

export async function getSalesOrder(organizationId: string, id: string) {
  return getSalesOrderWithRepo(await getReadRepo(), organizationId, id);
}

export async function listSalesOrdersForTenant(tenant: TenantContext, query: SalesOrderListQuery) {
  assertPermission(tenant, PERMISSIONS.SALES_READ);
  return listSalesOrders(tenant.organization.id, query);
}

export async function getSalesOrderForTenant(tenant: TenantContext, id: string) {
  assertPermission(tenant, PERMISSIONS.SALES_READ);
  return getSalesOrder(tenant.organization.id, id);
}

export async function createSalesOrderForTenant(tenant: TenantContext, input: CreateSalesOrderInput) {
  assertPermission(tenant, PERMISSIONS.SALES_WRITE);
  return createSalesOrder(tenant.organization.id, tenant.user.id, input);
}

export async function updateSalesOrderForTenant(tenant: TenantContext, id: string, input: UpdateSalesOrderInput) {
  assertPermission(tenant, PERMISSIONS.SALES_WRITE);
  return updateSalesOrder(tenant.organization.id, tenant.user.id, id, input);
}

export async function confirmSalesOrderForTenant(tenant: TenantContext, id: string) {
  assertPermission(tenant, PERMISSIONS.SALES_WRITE);
  return confirmSalesOrder(tenant.organization.id, tenant.user.id, id);
}

export async function cancelSalesOrderForTenant(tenant: TenantContext, id: string) {
  assertPermission(tenant, PERMISSIONS.SALES_WRITE);
  return cancelSalesOrder(tenant.organization.id, tenant.user.id, id);
}

export async function fulfillSalesOrderForTenant(tenant: TenantContext, id: string) {
  assertPermission(tenant, PERMISSIONS.SALES_WRITE);
  return fulfillSalesOrder(tenant.organization.id, tenant.user.id, id);
}
