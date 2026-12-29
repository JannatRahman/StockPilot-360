import type { PrismaClient } from "@/generated/prisma/client";
import { assertFinancePermission, type VerifiedFinanceActor } from "./auth";
import { FinanceServiceError } from "./errors";

function unavailable(): never { throw new FinanceServiceError(503, "SERVICE_UNAVAILABLE", "Finance supplier operations are temporarily unavailable."); }

export async function listSuppliers(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_INVOICE_READ"); return unavailable(); }
export async function createSupplier(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_INVOICE_WRITE", { isMutation: true }); return unavailable(); }
export async function updateSupplier(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_INVOICE_WRITE", { isMutation: true }); return unavailable(); }
