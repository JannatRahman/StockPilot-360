import type { PurchaseOrderStatus } from "../generated/prisma-client/enums.ts";
import type { InventoryBalanceDto, StockMovementDto } from "./inventory.ts";

export interface PurchaseOrderItemDto {
  id: string;
  organizationId: string;
  purchaseOrderId: string;
  productId: string;
  orderedQuantity: string;
  receivedQuantity: string;
  unitCost: string;
  createdAt: Date;
  updatedAt: Date;
  product?: {
    id: string;
    sku: string;
    name: string;
  };
}

export interface PurchaseOrderDto {
  id: string;
  organizationId: string;
  supplierId: string;
  warehouseId: string | null;
  orderNumber: string;
  status: PurchaseOrderStatus;
  expectedAt: Date | null;
  orderedAt: Date | null;
  cancelledAt: Date | null;
  note: string | null;
  createdByUserId: string | null;
  idempotencyKey: string | null;
  createdAt: Date;
  updatedAt: Date;
  supplier?: {
    id: string;
    code: string;
    name: string;
  };
  warehouse?: {
    id: string;
    code: string;
    name: string;
  } | null;
  items: PurchaseOrderItemDto[];
}

export interface PurchaseOrderMutationResult {
  replayed: boolean;
  purchaseOrder: PurchaseOrderDto;
}

export interface GoodsReceivedNoteItemDto {
  id: string;
  organizationId: string;
  goodsReceivedNoteId: string;
  purchaseOrderItemId: string;
  productId: string;
  receivedQuantity: string;
  stockMovementId: string | null;
  createdAt: Date;
  product?: {
    id: string;
    sku: string;
    name: string;
  };
}

export interface GoodsReceivedNoteDto {
  id: string;
  organizationId: string;
  purchaseOrderId: string;
  warehouseId: string;
  grnNumber: string;
  receivedAt: Date;
  receivedByUserId: string | null;
  note: string | null;
  idempotencyKey: string | null;
  createdAt: Date;
  updatedAt: Date;
  purchaseOrder?: {
    id: string;
    orderNumber: string;
    status: PurchaseOrderStatus;
  };
  warehouse?: {
    id: string;
    code: string;
    name: string;
  };
  items: GoodsReceivedNoteItemDto[];
}

export interface ReceiveGoodsResult {
  replayed: boolean;
  goodsReceivedNote: GoodsReceivedNoteDto;
  purchaseOrder: PurchaseOrderDto;
  balances: InventoryBalanceDto[];
  movements: StockMovementDto[];
}
