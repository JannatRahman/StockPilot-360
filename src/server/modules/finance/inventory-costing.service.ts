import type { PrismaClient } from "@/generated/prisma/client";
import { assertFinancePermission, type VerifiedFinanceActor } from "./auth";
import { FinanceServiceError } from "./errors";

export interface CreateOpeningInventoryInput {
  warehouseId: string;
  productId: string;
  quantity: string;
  unitCost: string;
  currencyCode: string;
  businessDate: string;
  idempotencyKey?: string;
}

export interface UnavailableFinanceResult {
  readonly idempotentReplay?: boolean;
  readonly alreadyPosted?: boolean;
  readonly alreadyExecuted?: boolean;
  readonly adjustment?: { readonly id: string };
  readonly totalCostDelta?: string | null;
}

function unavailable(): never {
  throw new FinanceServiceError(503, "SERVICE_UNAVAILABLE", "Finance and costing operations are temporarily unavailable.");
}

export async function listInventoryCostLayers(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_READ"); return unavailable(); }
export async function listInventoryCostEvents(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_READ"); return unavailable(); }
export async function createOpeningInventoryCostLayer(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true }); return unavailable(); }
export async function postGrnToCostLayers(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true }); return unavailable(); }
export async function listStockTransfers(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "STOCK_TRANSFER_READ"); return unavailable(); }
export async function createStockTransfer(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { if (!actor.permissions.has("STOCK_TRANSFER_WRITE") || actor.isReadOnly) assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true }); else assertFinancePermission(actor, "STOCK_TRANSFER_WRITE", { isMutation: true }); return unavailable(); }
export async function executeStockTransfer(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true }); return unavailable(); }
export async function decideStockTransfer(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "STOCK_TRANSFER_APPROVE", { isMutation: true }); return unavailable(); }
export async function submitStockTransfer(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "STOCK_TRANSFER_WRITE", { isMutation: true }); return unavailable(); }
export async function dispatchStockTransfer(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "STOCK_TRANSFER_DISPATCH", { isMutation: true }); return unavailable(); }
export async function receiveStockTransfer(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "STOCK_TRANSFER_RECEIVE", { isMutation: true }); return unavailable(); }
export async function listLandedCostDocuments(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_READ"); return unavailable(); }
export async function createLandedCostDocument(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true }); return unavailable(); }
export async function allocateLandedCostDocument(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true }); return unavailable(); }
export async function listStockAdjustments(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_READ"); return unavailable(); }
export async function createAndPostStockAdjustment(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true }); return unavailable(); }
export async function reverseStockAdjustment(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true }); return unavailable(); }
export async function dispatchFulfillmentWithFifoCogs(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "SALES_FULFILLMENT_WRITE", { isMutation: true }); return unavailable(); }
