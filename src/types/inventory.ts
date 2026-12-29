import type {
  ReservationStatus,
  StockMovementDirection,
  StockMovementType,
} from "../generated/prisma-client/enums.ts";

export interface InventoryBalanceDto {
  organizationId: string;
  productId: string;
  warehouseId: string;
  quantity: string;
  reservedQuantity: string;
  availableQuantity: string;
  updatedAt: Date;
  product?: {
    id: string;
    sku: string;
    name: string;
    status: string;
  };
  warehouse?: {
    id: string;
    code: string;
    name: string;
    isActive: boolean;
  };
}

export interface StockMovementDto {
  id: string;
  organizationId: string;
  productId: string;
  warehouseId: string;
  type: StockMovementType;
  direction: StockMovementDirection;
  quantity: string;
  balanceAfter: string;
  reference: string | null;
  note: string | null;
  createdByUserId: string | null;
  transferGroupId: string | null;
  idempotencyKey: string | null;
  occurredAt: Date;
  product?: {
    id: string;
    sku: string;
    name: string;
  };
  warehouse?: {
    id: string;
    code: string;
    name: string;
  };
  createdBy?: {
    id: string;
    name: string | null;
    email: string;
  } | null;
}

export interface InventoryMutationResult {
  replayed: boolean;
  balance: InventoryBalanceDto;
  movement: StockMovementDto;
}

export interface WarehouseTransferResult {
  replayed: boolean;
  transferGroupId: string;
  idempotencyKey: string | null;
  sourceBalance: InventoryBalanceDto;
  destinationBalance: InventoryBalanceDto;
  outboundMovement: StockMovementDto;
  inboundMovement: StockMovementDto;
}

export interface ReservationMutationResult {
  balance: InventoryBalanceDto;
}

export interface ReservationDto {
  id: string;
  organizationId: string;
  productId: string;
  warehouseId: string;
  quantity: string;
  status: ReservationStatus;
  reference: string | null;
  note: string | null;
  createdByUserId: string | null;
  releasedByUserId: string | null;
  consumedByUserId: string | null;
  idempotencyKey: string | null;
  releaseIdempotencyKey: string | null;
  consumeIdempotencyKey: string | null;
  releasedAt: Date | null;
  consumedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  product?: {
    id: string;
    sku: string;
    name: string;
  };
  warehouse?: {
    id: string;
    code: string;
    name: string;
  };
  createdBy?: {
    id: string;
    name: string | null;
    email: string;
  } | null;
  releasedBy?: {
    id: string;
    name: string | null;
    email: string;
  } | null;
  consumedBy?: {
    id: string;
    name: string | null;
    email: string;
  } | null;
}

export interface ReservationLifecycleResult {
  replayed: boolean;
  reservation: ReservationDto;
  balance: InventoryBalanceDto;
  movement?: StockMovementDto;
}
