import { apiRequest } from "@/lib/api-client";

export interface InventoryApiPage<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface InventoryBalanceRecord {
  organizationId: string;
  productId: string;
  warehouseId: string;
  quantity: string;
  reservedQuantity: string;
  availableQuantity: string;
  updatedAt: string;
  product?: { id: string; sku: string; name: string; status: string };
  warehouse?: { id: string; code: string; name: string; isActive: boolean };
}

export interface InventoryMovementRecord {
  id: string;
  organizationId: string;
  productId: string;
  warehouseId: string;
  type: "OPENING" | "INBOUND" | "OUTBOUND" | "ADJUSTMENT" | "TRANSFER_IN" | "TRANSFER_OUT";
  direction: "IN" | "OUT";
  quantity: string;
  balanceAfter: string;
  reference: string | null;
  note: string | null;
  createdByUserId: string | null;
  transferGroupId: string | null;
  occurredAt: string;
  product?: { id: string; sku: string; name: string };
  warehouse?: { id: string; code: string; name: string };
  createdBy?: { id: string; name: string | null; email: string } | null;
}

export interface InventoryWarehouseRecord {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { balances: number; movements: number };
}

export interface InventoryReportBalanceRecord {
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
  updatedAt: string;
}

export interface InventoryReportGroupRecord {
  id: string;
  code: string;
  name: string;
  status?: string;
  isActive?: boolean;
  quantity: string;
  reservedQuantity: string;
  availableQuantity: string;
}

export interface InventoryReportMovementRecord {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  type: InventoryMovementRecord["type"];
  direction: "IN" | "OUT";
  quantity: string;
  balanceAfter: string;
  reference: string | null;
  note: string | null;
  occurredAt: string;
}

export interface LowStockInventoryRecord {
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

function headers(organizationId: string, json = false): Record<string, string> {
  const selectedId = organizationId.trim();
  if (!selectedId) throw new Error("Select an organization first.");
  return { "x-organization-id": selectedId, ...(json ? { "Content-Type": "application/json" } : {}) };
}

async function allPages<T>(fetchPage: (page: number) => Promise<InventoryApiPage<T>>) {
  const first = await fetchPage(1);
  const remaining = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) => fetchPage(index + 2)));
  return [first, ...remaining].flatMap((page) => page.items);
}

export function listInventoryBalances(organizationId: string, options: { page?: number; pageSize?: number; search?: string; warehouseId?: string; productId?: string; inStockOnly?: boolean } = {}) {
  return apiRequest<InventoryApiPage<InventoryBalanceRecord>>("/api/v1/inventory", { headers: headers(organizationId), cache: "no-store", query: options });
}

export function listAllInventoryBalances(organizationId: string) {
  return allPages((page) => listInventoryBalances(organizationId, { page, pageSize: 100 }));
}

export function listStockMovements(organizationId: string, options: { page?: number; pageSize?: number; productId?: string; warehouseId?: string; type?: InventoryMovementRecord["type"]; direction?: "IN" | "OUT" } = {}) {
  return apiRequest<InventoryApiPage<InventoryMovementRecord>>("/api/v1/stock-movements", { headers: headers(organizationId), cache: "no-store", query: options });
}

export function listAllStockMovements(organizationId: string) {
  return allPages((page) => listStockMovements(organizationId, { page, pageSize: 100 }));
}

export function listStockAdjustments(organizationId: string, options: { page?: number; pageSize?: number; productId?: string; warehouseId?: string; direction?: "IN" | "OUT" } = {}) {
  return apiRequest<InventoryApiPage<InventoryMovementRecord>>("/api/v1/stock-adjustments", { headers: headers(organizationId), cache: "no-store", query: options });
}

export function listAllStockAdjustments(organizationId: string) {
  return allPages((page) => listStockAdjustments(organizationId, { page, pageSize: 100 }));
}

export function listWarehouses(organizationId: string, options: { page?: number; pageSize?: number; search?: string; isActive?: boolean } = {}) {
  return apiRequest<InventoryApiPage<InventoryWarehouseRecord>>("/api/v1/warehouses", { headers: headers(organizationId), cache: "no-store", query: options });
}

export function listAllWarehouses(organizationId: string) {
  return allPages((page) => listWarehouses(organizationId, { page, pageSize: 100 }));
}

export function listLowStockInventory(organizationId: string) {
  return apiRequest<LowStockInventoryRecord[]>("/api/v1/reports/inventory/low-stock", {
    headers: headers(organizationId),
    cache: "no-store",
  });
}

export function createInventoryAdjustment(organizationId: string, input: { productId: string; warehouseId: string; direction: "IN" | "OUT"; quantity: number; note: string; reference?: string | null }) {
  const idempotencyKey = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return apiRequest<{ replayed: boolean; balance: InventoryBalanceRecord; movement: InventoryMovementRecord }>("/api/v1/stock-adjustments", {
    method: "POST",
    headers: { ...headers(organizationId, true), "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ ...input, idempotencyKey }),
  });
}

export function listInventoryReportBalances(organizationId: string, options: { page?: number; pageSize?: number; productId?: string; warehouseId?: string; includeZero?: boolean; sortBy?: "updatedAt" | "productId" | "warehouseId"; sortOrder?: "asc" | "desc" } = {}) {
  return apiRequest<InventoryApiPage<InventoryReportBalanceRecord>>("/api/v1/reports/inventory/balances", { headers: headers(organizationId), cache: "no-store", query: options });
}

export function listAllInventoryReportBalances(organizationId: string, filters: { productId?: string; warehouseId?: string; includeZero?: boolean } = {}) {
  return allPages((page) => listInventoryReportBalances(organizationId, { ...filters, page, pageSize: 100, sortBy: "updatedAt", sortOrder: "desc" }));
}

export function listInventoryReportProducts(organizationId: string, options: { page?: number; pageSize?: number; productId?: string; warehouseId?: string; includeZero?: boolean; sortBy?: "productId" | "sku" | "name"; sortOrder?: "asc" | "desc" } = {}) {
  return apiRequest<InventoryApiPage<InventoryReportGroupRecord>>("/api/v1/reports/inventory/products", { headers: headers(organizationId), cache: "no-store", query: options });
}

export function listAllInventoryReportProducts(organizationId: string, filters: { productId?: string; warehouseId?: string; includeZero?: boolean } = {}) {
  return allPages((page) => listInventoryReportProducts(organizationId, { ...filters, page, pageSize: 100, sortBy: "name", sortOrder: "asc" }));
}

export function listInventoryReportWarehouses(organizationId: string, options: { page?: number; pageSize?: number; productId?: string; includeZero?: boolean; sortBy?: "warehouseId" | "code" | "name"; sortOrder?: "asc" | "desc" } = {}) {
  return apiRequest<InventoryApiPage<InventoryReportGroupRecord>>("/api/v1/reports/inventory/warehouses", { headers: headers(organizationId), cache: "no-store", query: options });
}

export function listAllInventoryReportWarehouses(organizationId: string, filters: { productId?: string; includeZero?: boolean } = {}) {
  return allPages((page) => listInventoryReportWarehouses(organizationId, { ...filters, page, pageSize: 100, sortBy: "name", sortOrder: "asc" }));
}

export function listInventoryReportMovements(organizationId: string, options: { page?: number; pageSize?: number; productId?: string; warehouseId?: string; type?: InventoryMovementRecord["type"]; direction?: "IN" | "OUT"; start?: string; end?: string; sortBy?: "occurredAt" | "productId" | "warehouseId" | "quantity"; sortOrder?: "asc" | "desc" } = {}) {
  return apiRequest<InventoryApiPage<InventoryReportMovementRecord>>("/api/v1/reports/inventory/movements", { headers: headers(organizationId), cache: "no-store", query: options });
}

export function listAllInventoryReportMovements(organizationId: string, filters: { productId?: string; warehouseId?: string; type?: InventoryMovementRecord["type"]; direction?: "IN" | "OUT"; start?: string; end?: string } = {}) {
  return allPages((page) => listInventoryReportMovements(organizationId, { ...filters, page, pageSize: 100, sortBy: "occurredAt", sortOrder: "desc" }));
}

export function getInventoryMovementSummary(organizationId: string, range: { start: string; end: string; productId?: string; warehouseId?: string; type?: InventoryMovementRecord["type"]; direction?: "IN" | "OUT" }) {
  return apiRequest<{ movementCount: number; inboundQuantity: string; outboundQuantity: string; netQuantity: string }>("/api/v1/reports/inventory/movements/summary", { headers: headers(organizationId), cache: "no-store", query: range });
}
