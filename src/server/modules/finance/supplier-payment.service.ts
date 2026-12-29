import type { PrismaClient } from "@/generated/prisma/client";
import { assertFinancePermission, type VerifiedFinanceActor } from "./auth";
import { FinanceServiceError } from "./errors";

export type SupplierPaymentMethodInput = "BANK_TRANSFER" | "CASH" | "CHEQUE" | "MOBILE_FINANCIAL_SERVICE";
export interface CreateSupplierPaymentInput { supplierId: string; paymentNumber: string; currencyCode: string; amount: string; paymentMethod: SupplierPaymentMethodInput; paymentReference: string; paymentDate: string; notes?: string | null; idempotencyKey?: string; }
export interface AllocationLineInput { invoiceId: string; paymentCurrencyAmount: string; invoiceCurrencyAmount?: string; }

function unavailable(): never { throw new FinanceServiceError(503, "SERVICE_UNAVAILABLE", "Supplier payment operations are temporarily unavailable."); }

export async function listSupplierPayments(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_PAYMENT_READ"); return unavailable(); }
export async function getSupplierPaymentById(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_PAYMENT_READ"); return unavailable(); }
export async function getUnallocatedSupplierCredits(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_PAYMENT_READ"); return unavailable(); }
export async function createSupplierPaymentDraft(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_PAYMENT_WRITE", { isMutation: true }); return unavailable(); }
export async function postSupplierPayment(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_PAYMENT_POST", { isMutation: true }); return unavailable(); }
export async function allocateSupplierPayment(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_PAYMENT_WRITE", { isMutation: true }); return unavailable(); }
export async function reverseSupplierPayment(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_PAYMENT_REVERSE", { isMutation: true }); return unavailable(); }
