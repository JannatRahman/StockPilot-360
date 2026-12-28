import type { PrismaClient } from "@/generated/prisma/client";

export const FINANCE_PERMISSION_KEYS = [
  "FINANCE_REPORT_READ",
  "AP_READ",
  "SUPPLIER_INVOICE_READ",
  "SUPPLIER_INVOICE_WRITE",
  "SUPPLIER_INVOICE_APPROVE",
  "SUPPLIER_INVOICE_APPROVE_EXCEPTION",
  "SUPPLIER_INVOICE_POST",
  "SUPPLIER_INVOICE_ADJUST",
  "SUPPLIER_PAYMENT_READ",
  "SUPPLIER_PAYMENT_WRITE",
  "SUPPLIER_PAYMENT_POST",
  "SUPPLIER_PAYMENT_REVERSE",
  "INVENTORY_COST_READ",
  "INVENTORY_COST_WRITE",
  "FX_RATE_OVERRIDE",
  "ACCOUNTING_PERIOD_MANAGE",
  "FINANCE_CONFIG_MANAGE",
] as const;

export type FinancePermissionKey = (typeof FINANCE_PERMISSION_KEYS)[number];

export const PURCHASE_ORDER_PERMISSION_KEYS = [
  "PURCHASE_ORDER_WRITE",
  "PURCHASE_ORDER_APPROVE",
  "PURCHASE_REQUISITION_WRITE",
  "PURCHASE_REQUISITION_APPROVE",
  "SUPPLIER_QUOTATION_WRITE",
  "PURCHASE_RETURN_WRITE",
  "PURCHASE_RETURN_APPROVE",
  "PURCHASE_RETURN_INSPECT",
  "STOCK_COUNT_WRITE",
  "STOCK_COUNT_APPROVE",
  "STOCK_COUNT_APPLY",
  "STOCK_TRANSFER_WRITE",
  "STOCK_TRANSFER_APPROVE",
  "STOCK_TRANSFER_DISPATCH",
  "STOCK_TRANSFER_RECEIVE",
] as const;

export type PurchaseOrderPermissionKey = (typeof PURCHASE_ORDER_PERMISSION_KEYS)[number];
export const SALES_PERMISSION_KEYS = ["SALES_ORDER_WRITE", "SALES_FULFILLMENT_WRITE"] as const;
export type SalesPermissionKey = (typeof SALES_PERMISSION_KEYS)[number];
export type OrganizationPermissionKey = FinancePermissionKey | PurchaseOrderPermissionKey | SalesPermissionKey;

export const ORGANIZATION_PERMISSION_KEYS: readonly OrganizationPermissionKey[] = [
  ...FINANCE_PERMISSION_KEYS,
  ...PURCHASE_ORDER_PERMISSION_KEYS,
  ...SALES_PERMISSION_KEYS,
];

export const FINANCE_PERMISSION_DEFINITIONS: ReadonlyArray<{
  key: FinancePermissionKey;
  description: string;
}> = [
  { key: "FINANCE_REPORT_READ", description: "View financial reports, AP aging, valuation, COGS, and FX summaries" },
  { key: "AP_READ", description: "View supplier Accounts Payable balances, open items, and aging" },
  { key: "SUPPLIER_INVOICE_READ", description: "Read supplier invoices, PO/GRN matches, and adjustments" },
  { key: "SUPPLIER_INVOICE_WRITE", description: "Create, edit, and submit draft supplier invoices" },
  { key: "SUPPLIER_INVOICE_APPROVE", description: "Approve or reject submitted supplier invoices (SoD enforced)" },
  { key: "SUPPLIER_INVOICE_APPROVE_EXCEPTION", description: "Approve non-PO or over-tolerance supplier invoices" },
  { key: "SUPPLIER_INVOICE_POST", description: "Post approved supplier invoices without duplicate AP recognition" },
  { key: "SUPPLIER_INVOICE_ADJUST", description: "Create and approve debit or credit adjustment notes" },
  { key: "SUPPLIER_PAYMENT_READ", description: "Read supplier payments, allocations, credits, and reversals" },
  { key: "SUPPLIER_PAYMENT_WRITE", description: "Create and edit draft supplier payments and allocate credits" },
  { key: "SUPPLIER_PAYMENT_POST", description: "Post draft supplier payments and snapshot FX rate" },
  { key: "SUPPLIER_PAYMENT_REVERSE", description: "Perform full payment reversal with mandatory reason" },
  { key: "INVENTORY_COST_READ", description: "View FIFO cost layers, cost events, landed costs, and COGS" },
  { key: "INVENTORY_COST_WRITE", description: "Create opening costs, landed-cost allocations, and cost adjustments" },
  { key: "FX_RATE_OVERRIDE", description: "Manually override exchange rates with mandatory reason" },
  { key: "ACCOUNTING_PERIOD_MANAGE", description: "Close or reopen accounting periods with audit trail" },
  { key: "FINANCE_CONFIG_MANAGE", description: "Configure invoice tolerances, approval thresholds, and timezone" },
];

export const PURCHASE_ORDER_PERMISSION_DEFINITIONS: ReadonlyArray<{
  key: PurchaseOrderPermissionKey;
  description: string;
}> = [
  { key: "PURCHASE_ORDER_WRITE", description: "Create, submit, send, and cancel eligible purchase orders" },
  { key: "PURCHASE_ORDER_APPROVE", description: "Approve or reject submitted purchase orders" },
  { key: "PURCHASE_REQUISITION_WRITE", description: "Create requisitions and record supplier quotations" },
  { key: "PURCHASE_REQUISITION_APPROVE", description: "Approve or reject submitted purchase requisitions" },
  { key: "SUPPLIER_QUOTATION_WRITE", description: "Record and compare supplier quotations" },
  { key: "PURCHASE_RETURN_WRITE", description: "Create and submit supplier purchase returns" },
  { key: "PURCHASE_RETURN_APPROVE", description: "Approve or reject supplier purchase returns" },
  { key: "PURCHASE_RETURN_INSPECT", description: "Inspect returned goods and record final disposition" },
  { key: "STOCK_COUNT_WRITE", description: "Create, count, and submit physical stock counts" },
  { key: "STOCK_COUNT_APPROVE", description: "Approve or reject stock count variances" },
  { key: "STOCK_COUNT_APPLY", description: "Apply approved count variances to inventory" },
  { key: "STOCK_TRANSFER_WRITE", description: "Create and submit warehouse transfers" },
  { key: "STOCK_TRANSFER_APPROVE", description: "Approve or reject warehouse transfers" },
  { key: "STOCK_TRANSFER_DISPATCH", description: "Dispatch approved warehouse transfers" },
  { key: "STOCK_TRANSFER_RECEIVE", description: "Receive warehouse transfers and record discrepancies" },
];

export const SALES_PERMISSION_DEFINITIONS: ReadonlyArray<{ key: SalesPermissionKey; description: string }> = [
  { key: "SALES_ORDER_WRITE", description: "Create, reserve, and cancel sales orders" },
  { key: "SALES_FULFILLMENT_WRITE", description: "Pick and fulfill reserved sales order quantities with inventory costing" },
];

export async function seedPermissions(prisma: PrismaClient): Promise<number> {
  let count = 0;
  for (const perm of [
    ...FINANCE_PERMISSION_DEFINITIONS,
    ...PURCHASE_ORDER_PERMISSION_DEFINITIONS,
    ...SALES_PERMISSION_DEFINITIONS,
  ]) {
    await prisma.permission.upsert({
      where: { key: perm.key },
      update: { description: perm.description },
      create: { key: perm.key, description: perm.description },
    });
    count += 1;
  }
  return count;
}
