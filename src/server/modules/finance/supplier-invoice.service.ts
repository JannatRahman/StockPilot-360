import type { PrismaClient } from "@/generated/prisma/client";
import { assertFinancePermission, type VerifiedFinanceActor } from "./auth";
import { FinanceServiceError } from "./errors";

export interface ReceiptAllocationInput { grnItemId: string; allocatedQty: string; allocatedAmount?: string; }
export interface InvoiceItemInput { productId?: string | null; poItemId?: string | null; description: string; quantity: string; unitPrice: string; discountType?: string | null; discountValue?: string | null; }
export interface CreateSupplierInvoiceInput { supplierId: string; invoiceNumber: string; currencyCode: string; invoiceDate: string; dueDate?: string | null; items: InvoiceItemInput[]; receiptAllocations?: ReceiptAllocationInput[]; idempotencyKey?: string; }

function unavailable(): never { throw new FinanceServiceError(503, "SERVICE_UNAVAILABLE", "Supplier invoice operations are temporarily unavailable."); }

export async function listSupplierInvoices(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_INVOICE_READ"); return unavailable(); }
export async function getSupplierInvoiceById(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_INVOICE_READ"); return unavailable(); }
export async function createSupplierInvoice(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_INVOICE_WRITE", { isMutation: true }); return unavailable(); }
export async function submitSupplierInvoice(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_INVOICE_WRITE", { isMutation: true }); return unavailable(); }
export async function decideSupplierInvoiceApproval(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_INVOICE_APPROVE", { isMutation: true }); return unavailable(); }
export async function postSupplierInvoice(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_INVOICE_POST", { isMutation: true }); return unavailable(); }
export async function cancelSupplierInvoice(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_INVOICE_WRITE", { isMutation: true }); return unavailable(); }
export async function createAndApplyInvoiceAdjustment(_prisma: PrismaClient, actor: VerifiedFinanceActor, ..._args: unknown[]): Promise<never> { assertFinancePermission(actor, "SUPPLIER_INVOICE_ADJUST", { isMutation: true }); return unavailable(); }
