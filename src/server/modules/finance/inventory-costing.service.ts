import type { PrismaClient } from "@/generated/prisma/client";
import { assertFinancePermission, type VerifiedFinanceActor } from "./auth";
import { FinanceServiceError } from "./errors";
export { createOpeningInventoryCostLayer, dispatchFulfillmentWithFifoCogs } from "./fifo-costing.service";
export type { CreateOpeningInventoryInput } from "./fifo-costing.service";

export interface UnavailableFinanceResult {
  readonly idempotentReplay?: boolean;
  readonly alreadyPosted?: boolean;
  readonly alreadyExecuted?: boolean;
  readonly adjustment?: { readonly id: string };
  readonly totalCostDelta?: string | null;
}

function unavailable(_context?: unknown): never {
  void _context;
  throw new FinanceServiceError(503, "SERVICE_UNAVAILABLE", "Finance and costing operations are temporarily unavailable.");
}

export async function listInventoryCostLayers(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_READ"); return unavailable(_args); }
export async function listInventoryCostEvents(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_READ"); return unavailable(_args); }
export async function postGrnToCostLayers(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true }); return unavailable(_args); }
export {
  listStockTransfers,
  createStockTransfer,
  executeStockTransfer,
  decideStockTransfer,
  submitStockTransfer,
  dispatchStockTransfer,
  receiveStockTransfer,
} from "./staged-stock-transfer.service";
export async function listLandedCostDocuments(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_READ"); return unavailable(_args); }
export async function createLandedCostDocument(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true }); return unavailable(_args); }
export async function allocateLandedCostDocument(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true }); return unavailable(_args); }
export async function listStockAdjustments(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_READ"); return unavailable(_args); }
export async function createAndPostStockAdjustment(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true }); return unavailable(_args); }
export async function reverseStockAdjustment(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<UnavailableFinanceResult> { assertFinancePermission(actor, "INVENTORY_COST_WRITE", { isMutation: true }); return unavailable(_args); }
