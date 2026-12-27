import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import {
  addAgingBuckets,
  createEmptyAgingBuckets,
  computeAsOfInvoiceSnapshot,
  formatUtcIsoDate,
  parseUtcIsoDate,
  sumAgingBuckets,
  toUtcDateOnly,
  type ApAgingBucketKey,
  type ApAgingBuckets,
  type InvoicePaymentStatus,
} from "./ap-math";
import { assertFinancePermission, type VerifiedFinanceActor } from "./auth";
import {
  addDecimalStrings,
  compareDecimalStrings,
  subtractDecimalStrings,
} from "./decimal";
import { FinanceServiceError } from "./errors";

export interface ApCommonOptions {
  supplierId?: string | null;
  currencyCode?: string | null;
  asOfDate?: string | null; // YYYY-MM-DD
  page?: number;
  pageSize?: number;
}

export interface ApInvoiceListOptions extends ApCommonOptions {
  paymentStatus?: InvoicePaymentStatus | null;
  overdueOnly?: boolean;
  openOnly?: boolean;
  page?: number;
  pageSize?: number;
}

type DbClient = PrismaClient | Prisma.TransactionClient;

function resolveAsOfDate(asOfDate?: string | null): Date {
  if (!asOfDate) {
    return toUtcDateOnly(new Date());
  }
  try {
    return parseUtcIsoDate(asOfDate);
  } catch {
    throw new FinanceServiceError(
      400,
      "INVALID_AS_OF_DATE",
      `Invalid asOfDate "${asOfDate}". Expected YYYY-MM-DD.`,
    );
  }
}

interface HydratedApInvoice {
  id: string;
  invoiceNumber: string;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  currencyCode: string;
  invoiceDate: string;
  dueDate: string;
  status: string;
  fxRate: string;
  totalAmount: string;
  debitAdjustmentTotal: string;
  creditAdjustmentTotal: string;
  excessCreditAmount: string;
  settledAmount: string;
  outstandingAmount: string;
  baseCarryingAtInvoiceRate: string;
  realizedFxGainLossBase: string;
  paymentStatus: InvoicePaymentStatus;
  isOverdue: boolean;
  daysOverdue: number;
  agingBucket: ApAgingBucketKey | null;
}

interface HydratedPaymentCredit {
  paymentId: string;
  paymentNumber: string;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  currencyCode: string;
  amount: string;
  asOfAllocatedAmount: string;
  asOfUnallocatedAmount: string;
  isReversedAsOf: boolean;
  status: string;
  paymentDate: string;
}

export async function loadApSnapshotData(
  db: DbClient,
  organizationId: string,
  asOfDate: Date,
  options: { supplierId?: string | null; currencyCode?: string | null },
): Promise<{
  invoices: HydratedApInvoice[];
  payments: HydratedPaymentCredit[];
}> {
  const normalizedCurrency = options.currencyCode
    ? options.currencyCode.toUpperCase()
    : undefined;

  // Execute flat sequential queries (no nested `include` graphs) so Prisma 7's
  // @prisma/adapter-pg never pipelines overlapping sub-queries onto one pg.Client
  // inside a RepeatableRead transaction.
  const invoiceRows = await db.supplierInvoice.findMany({
    where: {
      organizationId,
      status: { in: ["APPROVED", "POSTED"] },
      invoiceDate: { lte: asOfDate },
      ...(options.supplierId ? { supplierId: options.supplierId } : {}),
      ...(normalizedCurrency ? { currencyCode: normalizedCurrency } : {}),
    },
    select: {
      id: true,
      invoiceNumber: true,
      supplierId: true,
      currencyCode: true,
      invoiceDate: true,
      dueDate: true,
      status: true,
      fxRate: true,
      totalAmount: true,
    },
    orderBy: [
      { dueDate: "asc" },
      { invoiceDate: "asc" },
      { invoiceNumber: "asc" },
      { id: "asc" },
    ],
  });

  const paymentRows = await db.supplierPayment.findMany({
    where: {
      organizationId,
      status: { in: ["POSTED", "REVERSED"] },
      paymentDate: { lte: asOfDate },
      ...(options.supplierId ? { supplierId: options.supplierId } : {}),
      ...(normalizedCurrency ? { currencyCode: normalizedCurrency } : {}),
    },
    select: {
      id: true,
      paymentNumber: true,
      supplierId: true,
      currencyCode: true,
      amount: true,
      status: true,
      paymentDate: true,
    },
    orderBy: [{ paymentDate: "asc" }, { paymentNumber: "asc" }, { id: "asc" }],
  });

  const supplierIds = [
    ...new Set([
      ...invoiceRows.map((i) => i.supplierId),
      ...paymentRows.map((p) => p.supplierId),
    ]),
  ];
  const supplierMap = new Map<string, { id: string; code: string; name: string }>();
  if (supplierIds.length > 0) {
    const suppliers = await db.supplier.findMany({
      where: { organizationId, id: { in: supplierIds } },
      select: { id: true, code: true, name: true },
    });
    for (const s of suppliers) {
      supplierMap.set(s.id, s);
    }
  }

  const invoiceIds = invoiceRows.map((i) => i.id);
  const adjustmentsByInvoice = new Map<
    string,
    Array<{ id: string; type: "DEBIT_NOTE" | "CREDIT_NOTE"; adjustmentDate: Date; amount: Prisma.Decimal }>
  >();
  const adjustmentIds: string[] = [];
  if (invoiceIds.length > 0) {
    const adjRows = await db.supplierInvoiceAdjustment.findMany({
      where: {
        organizationId,
        invoiceId: { in: invoiceIds },
        status: "POSTED",
        adjustmentDate: { lte: asOfDate },
      },
      select: { id: true, invoiceId: true, type: true, adjustmentDate: true, amount: true },
      orderBy: [{ adjustmentDate: "asc" }, { id: "asc" }],
    });
    for (const adj of adjRows) {
      adjustmentIds.push(adj.id);
      const list = adjustmentsByInvoice.get(adj.invoiceId) ?? [];
      list.push(adj);
      adjustmentsByInvoice.set(adj.invoiceId, list);
    }
  }

  const paymentIds = paymentRows.map((p) => p.id);
  const allocsByInvoice = new Map<
    string,
    Array<{
      id: string;
      invoiceId: string;
      paymentId: string;
      paymentCurrencyAmount: Prisma.Decimal;
      invoiceCurrencyAmount: Prisma.Decimal;
      realizedFxGainLossBase: Prisma.Decimal;
      reversalId: string | null;
    }>
  >();
  const allocsByPayment = new Map<
    string,
    Array<{
      id: string;
      invoiceId: string;
      paymentId: string;
      paymentCurrencyAmount: Prisma.Decimal;
      invoiceCurrencyAmount: Prisma.Decimal;
      realizedFxGainLossBase: Prisma.Decimal;
      reversalId: string | null;
    }>
  >();
  const allocPaymentIds = new Set<string>(paymentIds);
  const reversalIds = new Set<string>();

  if (invoiceIds.length > 0 || paymentIds.length > 0) {
    const allocRows = await db.paymentAllocation.findMany({
      where: {
        organizationId,
        OR: [
          ...(invoiceIds.length > 0 ? [{ invoiceId: { in: invoiceIds } }] : []),
          ...(paymentIds.length > 0 ? [{ paymentId: { in: paymentIds } }] : []),
        ],
      },
      select: {
        id: true,
        invoiceId: true,
        paymentId: true,
        paymentCurrencyAmount: true,
        invoiceCurrencyAmount: true,
        realizedFxGainLossBase: true,
        reversalId: true,
      },
      orderBy: [{ allocatedAt: "asc" }, { id: "asc" }],
    });
    for (const a of allocRows) {
      allocPaymentIds.add(a.paymentId);
      if (a.reversalId) reversalIds.add(a.reversalId);
      const invList = allocsByInvoice.get(a.invoiceId) ?? [];
      invList.push(a);
      allocsByInvoice.set(a.invoiceId, invList);
      const payList = allocsByPayment.get(a.paymentId) ?? [];
      payList.push(a);
      allocsByPayment.set(a.paymentId, payList);
    }
  }

  const paymentMetaMap = new Map<string, { status: string; paymentDate: Date }>();
  for (const p of paymentRows) {
    paymentMetaMap.set(p.id, { status: p.status, paymentDate: p.paymentDate });
  }
  const missingPayIds = [...allocPaymentIds].filter((id) => !paymentMetaMap.has(id));
  if (missingPayIds.length > 0) {
    const extraPayments = await db.supplierPayment.findMany({
      where: { organizationId, id: { in: missingPayIds } },
      select: { id: true, status: true, paymentDate: true },
    });
    for (const p of extraPayments) {
      paymentMetaMap.set(p.id, { status: p.status, paymentDate: p.paymentDate });
    }
  }

  const reversalDateById = new Map<string, Date>();
  const reversalDateByPaymentId = new Map<string, Date>();
  if (reversalIds.size > 0 || paymentIds.length > 0) {
    const revRows = await db.paymentReversal.findMany({
      where: {
        organizationId,
        OR: [
          ...(reversalIds.size > 0 ? [{ id: { in: [...reversalIds] } }] : []),
          ...(paymentIds.length > 0 ? [{ paymentId: { in: paymentIds } }] : []),
        ],
      },
      select: { id: true, paymentId: true, reversalDate: true },
    });
    for (const r of revRows) {
      reversalDateById.set(r.id, r.reversalDate);
      reversalDateByPaymentId.set(r.paymentId, r.reversalDate);
    }
  }

  const rawInvoices = invoiceRows.map((inv) => ({
    ...inv,
    supplier: supplierMap.get(inv.supplierId) ?? { id: inv.supplierId, code: "", name: "" },
    adjustments: adjustmentsByInvoice.get(inv.id) ?? [],
    paymentAllocations: (allocsByInvoice.get(inv.id) ?? []).map((a) => ({
      ...a,
      payment: paymentMetaMap.get(a.paymentId) ?? { status: "DRAFT", paymentDate: asOfDate },
      reversal: a.reversalId && reversalDateById.has(a.reversalId)
        ? { reversalDate: reversalDateById.get(a.reversalId)! }
        : null,
    })),
  }));

  const rawPayments = paymentRows.map((p) => ({
    ...p,
    supplier: supplierMap.get(p.supplierId) ?? { id: p.supplierId, code: "", name: "" },
    allocations: (allocsByPayment.get(p.id) ?? []).map((a) => ({
      ...a,
      reversal: a.reversalId && reversalDateById.has(a.reversalId)
        ? { reversalDate: reversalDateById.get(a.reversalId)! }
        : null,
    })),
    reversal: reversalDateByPaymentId.has(p.id)
      ? { reversalDate: reversalDateByPaymentId.get(p.id)! }
      : null,
  }));

  // Fetch authoritative ApLedgerEntry amounts for posted adjustments (handles capped CREDIT_NOTE accurately)
  const adjustmentLedgerMap = new Map<string, string>();
  if (adjustmentIds.length > 0) {
    const adjLedgerRows = await db.apLedgerEntry.findMany({
      where: {
        organizationId,
        sourceType: "SUPPLIER_INVOICE_ADJUSTMENT",
        sourceId: { in: adjustmentIds },
        businessDate: { lte: asOfDate },
      },
      select: { sourceId: true, amount: true },
    });
    for (const row of adjLedgerRows) {
      const raw = row.amount.toString();
      const absAmt = raw.startsWith("-") ? raw.slice(1) : raw;
      adjustmentLedgerMap.set(row.sourceId, absAmt);
    }
  }

  const asOfMs = asOfDate.getTime();

  const invoices: HydratedApInvoice[] = rawInvoices.map((inv) => {
    const fxRate = inv.fxRate ? inv.fxRate.toString() : "1.00000000";
    let excessCreditAmount = "0.0000";

    const adjInputs = inv.adjustments.map((adj) => {
      const requested = adj.amount.toString();
      const applied = adjustmentLedgerMap.get(adj.id) ?? requested;
      if (adj.type === "CREDIT_NOTE") {
        const diff = subtractDecimalStrings(requested, applied, 4);
        if (compareDecimalStrings(diff, "0.0000", 4) > 0) {
          excessCreditAmount = addDecimalStrings(excessCreditAmount, diff, 4);
        }
      }
      return {
        type: adj.type,
        adjustmentDate: adj.adjustmentDate,
        appliedAmount: applied,
      };
    });

    const allocInputs = inv.paymentAllocations
      .filter((a) => a.payment.status === "POSTED" || a.payment.status === "REVERSED")
      .map((a) => ({
        invoiceCurrencyAmount: a.invoiceCurrencyAmount.toString(),
        realizedFxGainLossBase: a.realizedFxGainLossBase.toString(),
        paymentDate: a.payment.paymentDate,
        reversalDate: a.reversal?.reversalDate ?? null,
      }));

    const snap = computeAsOfInvoiceSnapshot({
      asOfDate,
      dueDate: inv.dueDate,
      totalAmount: inv.totalAmount.toString(),
      fxRate,
      adjustments: adjInputs,
      allocations: allocInputs,
    });

    return {
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      supplierId: inv.supplierId,
      supplierCode: inv.supplier.code,
      supplierName: inv.supplier.name,
      currencyCode: inv.currencyCode,
      invoiceDate: formatUtcIsoDate(inv.invoiceDate),
      dueDate: formatUtcIsoDate(inv.dueDate),
      status: inv.status,
      fxRate,
      totalAmount: snap.totalAmount,
      debitAdjustmentTotal: snap.debitAdjustmentTotal,
      creditAdjustmentTotal: snap.creditAdjustmentTotal,
      excessCreditAmount,
      settledAmount: snap.settledAmount,
      outstandingAmount: snap.outstandingAmount,
      baseCarryingAtInvoiceRate: snap.baseCarryingAtInvoiceRate,
      realizedFxGainLossBase: snap.realizedFxGainLossBase,
      paymentStatus: snap.paymentStatus,
      isOverdue: snap.isOverdue,
      daysOverdue: snap.daysOverdue,
      agingBucket: snap.agingBucket,
    };
  });

  const payments: HydratedPaymentCredit[] = rawPayments.map((p) => {
    const isReversedAsOf =
      p.reversal !== null &&
      toUtcDateOnly(p.reversal.reversalDate).getTime() <= asOfMs;

    let asOfAllocatedAmount = "0.0000";
    if (!isReversedAsOf) {
      for (const alloc of p.allocations) {
        const allocReversedAsOf =
          alloc.reversal !== null &&
          toUtcDateOnly(alloc.reversal.reversalDate).getTime() <= asOfMs;
        if (allocReversedAsOf) continue;
        asOfAllocatedAmount = addDecimalStrings(
          asOfAllocatedAmount,
          alloc.paymentCurrencyAmount.toString(),
          4,
        );
      }
    }

    const amountStr = addDecimalStrings("0.0000", p.amount.toString(), 4);
    const asOfUnallocatedAmount = isReversedAsOf
      ? "0.0000"
      : subtractDecimalStrings(amountStr, asOfAllocatedAmount, 4);

    return {
      paymentId: p.id,
      paymentNumber: p.paymentNumber,
      supplierId: p.supplierId,
      supplierCode: p.supplier.code,
      supplierName: p.supplier.name,
      currencyCode: p.currencyCode,
      amount: amountStr,
      asOfAllocatedAmount,
      asOfUnallocatedAmount,
      isReversedAsOf,
      status: isReversedAsOf ? "REVERSED" : "POSTED",
      paymentDate: formatUtcIsoDate(p.paymentDate),
    };
  });

  return { invoices, payments };
}

/**
 * Supplier-wise and currency-wise Accounts Payable balances as of a given date.
 * Never combines balances across currencies.
 */
export async function loadApSupplierBalancesScoped(
  db: DbClient,
  organizationId: string,
  options: ApCommonOptions = {},
) {
  const asOfDate = resolveAsOfDate(options.asOfDate);

  const { invoices, payments } = await loadApSnapshotData(
    db,
    organizationId,
    asOfDate,
    options,
  );

  interface SupplierCurrencyBalance {
    supplierId: string;
    supplierCode: string;
    supplierName: string;
    currencyCode: string;
    invoicedTotal: string;
    debitAdjustmentTotal: string;
    creditAdjustmentTotal: string;
    excessCreditNoteTotal: string;
    settledTotal: string;
    outstandingTotal: string;
    overdueTotal: string;
    unallocatedCreditTotal: string;
    netPayableTotal: string;
    invoiceCount: number;
    openInvoiceCount: number;
    overdueInvoiceCount: number;
  }

  const bySupCur = new Map<string, SupplierCurrencyBalance>();

  function getOrInitSupCur(info: {
    supplierId: string;
    supplierCode: string;
    supplierName: string;
    currencyCode: string;
  }): SupplierCurrencyBalance {
    const key = `${info.supplierId}::${info.currencyCode}`;
    let row = bySupCur.get(key);
    if (!row) {
      row = {
        supplierId: info.supplierId,
        supplierCode: info.supplierCode,
        supplierName: info.supplierName,
        currencyCode: info.currencyCode,
        invoicedTotal: "0.0000",
        debitAdjustmentTotal: "0.0000",
        creditAdjustmentTotal: "0.0000",
        excessCreditNoteTotal: "0.0000",
        settledTotal: "0.0000",
        outstandingTotal: "0.0000",
        overdueTotal: "0.0000",
        unallocatedCreditTotal: "0.0000",
        netPayableTotal: "0.0000",
        invoiceCount: 0,
        openInvoiceCount: 0,
        overdueInvoiceCount: 0,
      };
      bySupCur.set(key, row);
    }
    return row;
  }

  for (const inv of invoices) {
    const row = getOrInitSupCur(inv);
    row.invoicedTotal = addDecimalStrings(row.invoicedTotal, inv.totalAmount, 4);
    row.debitAdjustmentTotal = addDecimalStrings(
      row.debitAdjustmentTotal,
      inv.debitAdjustmentTotal,
      4,
    );
    row.creditAdjustmentTotal = addDecimalStrings(
      row.creditAdjustmentTotal,
      inv.creditAdjustmentTotal,
      4,
    );
    row.excessCreditNoteTotal = addDecimalStrings(
      row.excessCreditNoteTotal,
      inv.excessCreditAmount,
      4,
    );
    row.settledTotal = addDecimalStrings(row.settledTotal, inv.settledAmount, 4);
    row.outstandingTotal = addDecimalStrings(
      row.outstandingTotal,
      inv.outstandingAmount,
      4,
    );
    row.invoiceCount += 1;
    if (compareDecimalStrings(inv.outstandingAmount, "0.0000", 4) > 0) {
      row.openInvoiceCount += 1;
    }
    if (inv.isOverdue) {
      row.overdueTotal = addDecimalStrings(
        row.overdueTotal,
        inv.outstandingAmount,
        4,
      );
      row.overdueInvoiceCount += 1;
    }
  }

  for (const pay of payments) {
    if (pay.isReversedAsOf) continue;
    if (compareDecimalStrings(pay.asOfUnallocatedAmount, "0.0000", 4) <= 0) {
      continue;
    }
    const row = getOrInitSupCur(pay);
    row.unallocatedCreditTotal = addDecimalStrings(
      row.unallocatedCreditTotal,
      pay.asOfUnallocatedAmount,
      4,
    );
  }

  const allBalances = Array.from(bySupCur.values())
    .map((r) => ({
      ...r,
      netPayableTotal: subtractDecimalStrings(
        r.outstandingTotal,
        r.unallocatedCreditTotal,
        4,
      ),
    }))
    .sort((a, b) => {
      const nameCmp = a.supplierName.localeCompare(b.supplierName);
      if (nameCmp !== 0) return nameCmp;
      const supCmp = a.supplierId.localeCompare(b.supplierId);
      if (supCmp !== 0) return supCmp;
      return a.currencyCode.localeCompare(b.currencyCode);
    });

  // Currency-wise rollup over the full filtered dataset (never mixes across currencies)
  const byCurrency = new Map<
    string,
    {
      currencyCode: string;
      supplierCount: number;
      invoicedTotal: string;
      debitAdjustmentTotal: string;
      creditAdjustmentTotal: string;
      excessCreditNoteTotal: string;
      settledTotal: string;
      outstandingTotal: string;
      overdueTotal: string;
      unallocatedCreditTotal: string;
      netPayableTotal: string;
      invoiceCount: number;
      openInvoiceCount: number;
      overdueInvoiceCount: number;
    }
  >();

  for (const b of allBalances) {
    const cur = byCurrency.get(b.currencyCode);
    if (!cur) {
      byCurrency.set(b.currencyCode, {
        currencyCode: b.currencyCode,
        supplierCount: 1,
        invoicedTotal: b.invoicedTotal,
        debitAdjustmentTotal: b.debitAdjustmentTotal,
        creditAdjustmentTotal: b.creditAdjustmentTotal,
        excessCreditNoteTotal: b.excessCreditNoteTotal,
        settledTotal: b.settledTotal,
        outstandingTotal: b.outstandingTotal,
        overdueTotal: b.overdueTotal,
        unallocatedCreditTotal: b.unallocatedCreditTotal,
        netPayableTotal: b.netPayableTotal,
        invoiceCount: b.invoiceCount,
        openInvoiceCount: b.openInvoiceCount,
        overdueInvoiceCount: b.overdueInvoiceCount,
      });
    } else {
      cur.supplierCount += 1;
      cur.invoicedTotal = addDecimalStrings(cur.invoicedTotal, b.invoicedTotal, 4);
      cur.debitAdjustmentTotal = addDecimalStrings(
        cur.debitAdjustmentTotal,
        b.debitAdjustmentTotal,
        4,
      );
      cur.creditAdjustmentTotal = addDecimalStrings(
        cur.creditAdjustmentTotal,
        b.creditAdjustmentTotal,
        4,
      );
      cur.excessCreditNoteTotal = addDecimalStrings(
        cur.excessCreditNoteTotal,
        b.excessCreditNoteTotal,
        4,
      );
      cur.settledTotal = addDecimalStrings(cur.settledTotal, b.settledTotal, 4);
      cur.outstandingTotal = addDecimalStrings(
        cur.outstandingTotal,
        b.outstandingTotal,
        4,
      );
      cur.overdueTotal = addDecimalStrings(cur.overdueTotal, b.overdueTotal, 4);
      cur.unallocatedCreditTotal = addDecimalStrings(
        cur.unallocatedCreditTotal,
        b.unallocatedCreditTotal,
        4,
      );
      cur.netPayableTotal = addDecimalStrings(
        cur.netPayableTotal,
        b.netPayableTotal,
        4,
      );
      cur.invoiceCount += b.invoiceCount;
      cur.openInvoiceCount += b.openInvoiceCount;
      cur.overdueInvoiceCount += b.overdueInvoiceCount;
    }
  }

  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 100));
  const total = allBalances.length;
  const start = (page - 1) * pageSize;
  const balances = allBalances.slice(start, start + pageSize);

  return {
    asOfDate: formatUtcIsoDate(asOfDate),
    balances,
    total,
    page,
    pageSize,
    currencySummaries: Array.from(byCurrency.values()).sort((a, b) =>
      a.currencyCode.localeCompare(b.currencyCode),
    ),
  };
}

/**
 * Supplier-wise and currency-wise Accounts Payable balances as of a given date.
 * Never combines balances across currencies.
 */
export async function getApSupplierBalances(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: ApCommonOptions = {},
) {
  assertFinancePermission(actor, "AP_READ");
  return loadApSupplierBalancesScoped(prisma, actor.organizationId, options);
}

/**
 * Paginated invoice-level AP payment status & outstanding tracking as of a given date.
 */
export async function listApInvoices(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: ApInvoiceListOptions = {},
) {
  assertFinancePermission(actor, "AP_READ");
  const asOfDate = resolveAsOfDate(options.asOfDate);
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));

  const { invoices } = await loadApSnapshotData(
    prisma,
    actor.organizationId,
    asOfDate,
    options,
  );

  const filtered = invoices.filter((inv) => {
    if (options.paymentStatus && inv.paymentStatus !== options.paymentStatus) {
      return false;
    }
    if (options.overdueOnly && !inv.isOverdue) {
      return false;
    }
    if (
      options.openOnly &&
      compareDecimalStrings(inv.outstandingAmount, "0.0000", 4) <= 0
    ) {
      return false;
    }
    return true;
  });

  const total = filtered.length;
  const start = (page - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);

  return {
    asOfDate: formatUtcIsoDate(asOfDate),
    items,
    total,
    page,
    pageSize,
  };
}

/**
 * AP Aging report with buckets (CURRENT, 1-30, 31-60, 61-90, 90+)
 * grouped strictly by (supplierId, currencyCode) and rolled up by currencyCode.
 */
export async function loadApAgingReportScoped(
  db: DbClient,
  organizationId: string,
  options: ApCommonOptions = {},
) {
  const asOfDate = resolveAsOfDate(options.asOfDate);

  const { invoices } = await loadApSnapshotData(
    db,
    organizationId,
    asOfDate,
    options,
  );

  interface AgingRow {
    supplierId: string;
    supplierCode: string;
    supplierName: string;
    currencyCode: string;
    buckets: ApAgingBuckets;
    totalOutstanding: string;
    openInvoiceCount: number;
  }

  const bySupCur = new Map<string, AgingRow>();
  for (const inv of invoices) {
    if (
      !inv.agingBucket ||
      compareDecimalStrings(inv.outstandingAmount, "0.0000", 4) <= 0
    ) {
      continue;
    }
    const key = `${inv.supplierId}::${inv.currencyCode}`;
    let row = bySupCur.get(key);
    if (!row) {
      row = {
        supplierId: inv.supplierId,
        supplierCode: inv.supplierCode,
        supplierName: inv.supplierName,
        currencyCode: inv.currencyCode,
        buckets: createEmptyAgingBuckets(),
        totalOutstanding: "0.0000",
        openInvoiceCount: 0,
      };
      bySupCur.set(key, row);
    }
    row.buckets[inv.agingBucket] = addDecimalStrings(
      row.buckets[inv.agingBucket],
      inv.outstandingAmount,
      4,
    );
    row.openInvoiceCount += 1;
  }

  const allRows = Array.from(bySupCur.values())
    .map((r) => ({
      ...r,
      totalOutstanding: sumAgingBuckets(r.buckets),
    }))
    .sort((a, b) => {
      const nameCmp = a.supplierName.localeCompare(b.supplierName);
      if (nameCmp !== 0) return nameCmp;
      const supCmp = a.supplierId.localeCompare(b.supplierId);
      if (supCmp !== 0) return supCmp;
      return a.currencyCode.localeCompare(b.currencyCode);
    });

  const byCurrency = new Map<
    string,
    {
      currencyCode: string;
      buckets: ApAgingBuckets;
      totalOutstanding: string;
      openInvoiceCount: number;
    }
  >();

  for (const r of allRows) {
    const existing = byCurrency.get(r.currencyCode);
    if (!existing) {
      byCurrency.set(r.currencyCode, {
        currencyCode: r.currencyCode,
        buckets: { ...r.buckets },
        totalOutstanding: r.totalOutstanding,
        openInvoiceCount: r.openInvoiceCount,
      });
    } else {
      existing.buckets = addAgingBuckets(existing.buckets, r.buckets);
      existing.totalOutstanding = sumAgingBuckets(existing.buckets);
      existing.openInvoiceCount += r.openInvoiceCount;
    }
  }

  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 100));
  const total = allRows.length;
  const start = (page - 1) * pageSize;
  const rows = allRows.slice(start, start + pageSize);

  return {
    asOfDate: formatUtcIsoDate(asOfDate),
    rows,
    total,
    page,
    pageSize,
    currencySummaries: Array.from(byCurrency.values()).sort((a, b) =>
      a.currencyCode.localeCompare(b.currencyCode),
    ),
  };
}

/**
 * AP Aging report with buckets (CURRENT, 1-30, 31-60, 61-90, 90+)
 * grouped strictly by (supplierId, currencyCode) and rolled up by currencyCode.
 */
export async function getApAgingReport(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: ApCommonOptions = {},
) {
  assertFinancePermission(actor, "AP_READ");
  return loadApAgingReportScoped(prisma, actor.organizationId, options);
}

/**
 * Reconciles authoritative SupplierInvoice balances, adjustments, payments,
 * allocations, reversals, and ApLedgerEntry rows inside a RepeatableRead snapshot.
 */
export async function getApReconciliationReport(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: ApCommonOptions = {},
) {
  assertFinancePermission(actor, "AP_READ");
  const asOfDate = resolveAsOfDate(options.asOfDate);
  const normalizedCurrency = options.currencyCode
    ? options.currencyCode.toUpperCase()
    : undefined;

  return prisma.$transaction(
    async (tx) => {
      const { invoices, payments } = await loadApSnapshotData(
        tx,
        actor.organizationId,
        asOfDate,
        options,
      );

      const ledgerEntries = await tx.apLedgerEntry.findMany({
        where: {
          organizationId: actor.organizationId,
          businessDate: { lte: asOfDate },
          ...(options.supplierId ? { supplierId: options.supplierId } : {}),
          ...(normalizedCurrency ? { currencyCode: normalizedCurrency } : {}),
        },
        include: {
          supplier: { select: { id: true, code: true, name: true } },
        },
        orderBy: [{ businessDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      });

      interface ReconRow {
        supplierId: string;
        supplierCode: string;
        supplierName: string;
        currencyCode: string;
        // Invoice subledger totals
        invoiceTotal: string;
        invoiceDebitAdjustments: string;
        invoiceCreditAdjustments: string;
        excessCreditNotes: string;
        invoiceSettledTotal: string;
        invoiceOutstandingTotal: string;
        invoiceBaseCarryingTotal: string;
        realizedFxGainLossBase: string;
        // ApLedgerEntry totals
        ledgerInvoiceApproval: string;
        ledgerAdjustmentDebit: string;
        ledgerAdjustmentCredit: string;
        ledgerPaymentAllocation: string;
        ledgerAllocationReversal: string;
        ledgerNetAmount: string;
        ledgerNetBaseAmount: string;
        // Payment subledger totals
        postedPaymentsTotal: string;
        allocatedPaymentsTotal: string;
        unallocatedCreditTotal: string;
        reversedPaymentsTotal: string;
        paymentAllocationCheckDiscrepancy: string;
        // Reconciliation checks
        discrepancyAmount: string;
        reconciledBaseTotal: string;
        baseDiscrepancyAmount: string;
        isReconciled: boolean;
      }

      const bySupCur = new Map<string, ReconRow>();
      function getOrInit(info: {
        supplierId: string;
        supplierCode: string;
        supplierName: string;
        currencyCode: string;
      }): ReconRow {
        const key = `${info.supplierId}::${info.currencyCode}`;
        let row = bySupCur.get(key);
        if (!row) {
          row = {
            supplierId: info.supplierId,
            supplierCode: info.supplierCode,
            supplierName: info.supplierName,
            currencyCode: info.currencyCode,
            invoiceTotal: "0.0000",
            invoiceDebitAdjustments: "0.0000",
            invoiceCreditAdjustments: "0.0000",
            excessCreditNotes: "0.0000",
            invoiceSettledTotal: "0.0000",
            invoiceOutstandingTotal: "0.0000",
            invoiceBaseCarryingTotal: "0.0000",
            realizedFxGainLossBase: "0.0000",
            ledgerInvoiceApproval: "0.0000",
            ledgerAdjustmentDebit: "0.0000",
            ledgerAdjustmentCredit: "0.0000",
            ledgerPaymentAllocation: "0.0000",
            ledgerAllocationReversal: "0.0000",
            ledgerNetAmount: "0.0000",
            ledgerNetBaseAmount: "0.0000",
            postedPaymentsTotal: "0.0000",
            allocatedPaymentsTotal: "0.0000",
            unallocatedCreditTotal: "0.0000",
            reversedPaymentsTotal: "0.0000",
            paymentAllocationCheckDiscrepancy: "0.0000",
            discrepancyAmount: "0.0000",
            reconciledBaseTotal: "0.0000",
            baseDiscrepancyAmount: "0.0000",
            isReconciled: true,
          };
          bySupCur.set(key, row);
        }
        return row;
      }

      // Accumulate authoritative invoice totals
      for (const inv of invoices) {
        const row = getOrInit(inv);
        row.invoiceTotal = addDecimalStrings(row.invoiceTotal, inv.totalAmount, 4);
        row.invoiceDebitAdjustments = addDecimalStrings(
          row.invoiceDebitAdjustments,
          inv.debitAdjustmentTotal,
          4,
        );
        row.invoiceCreditAdjustments = addDecimalStrings(
          row.invoiceCreditAdjustments,
          inv.creditAdjustmentTotal,
          4,
        );
        row.excessCreditNotes = addDecimalStrings(
          row.excessCreditNotes,
          inv.excessCreditAmount,
          4,
        );
        row.invoiceSettledTotal = addDecimalStrings(
          row.invoiceSettledTotal,
          inv.settledAmount,
          4,
        );
        row.invoiceOutstandingTotal = addDecimalStrings(
          row.invoiceOutstandingTotal,
          inv.outstandingAmount,
          4,
        );
        row.invoiceBaseCarryingTotal = addDecimalStrings(
          row.invoiceBaseCarryingTotal,
          inv.baseCarryingAtInvoiceRate,
          4,
        );
        row.realizedFxGainLossBase = addDecimalStrings(
          row.realizedFxGainLossBase,
          inv.realizedFxGainLossBase,
          4,
        );
      }

      // Accumulate ApLedgerEntry totals
      for (const entry of ledgerEntries) {
        const row = getOrInit({
          supplierId: entry.supplierId,
          supplierCode: entry.supplier.code,
          supplierName: entry.supplier.name,
          currencyCode: entry.currencyCode,
        });
        const amt = entry.amount.toString();
        const baseAmt = entry.baseAmount.toString();

        switch (entry.entryType) {
          case "INVOICE_APPROVAL":
            row.ledgerInvoiceApproval = addDecimalStrings(
              row.ledgerInvoiceApproval,
              amt,
              4,
            );
            break;
          case "ADJUSTMENT_DEBIT":
            row.ledgerAdjustmentDebit = addDecimalStrings(
              row.ledgerAdjustmentDebit,
              amt,
              4,
            );
            break;
          case "ADJUSTMENT_CREDIT":
            row.ledgerAdjustmentCredit = addDecimalStrings(
              row.ledgerAdjustmentCredit,
              amt,
              4,
            );
            break;
          case "PAYMENT_ALLOCATION":
            row.ledgerPaymentAllocation = addDecimalStrings(
              row.ledgerPaymentAllocation,
              amt,
              4,
            );
            break;
          case "ALLOCATION_REVERSAL":
            row.ledgerAllocationReversal = addDecimalStrings(
              row.ledgerAllocationReversal,
              amt,
              4,
            );
            break;
        }
        row.ledgerNetAmount = addDecimalStrings(row.ledgerNetAmount, amt, 4);
        row.ledgerNetBaseAmount = addDecimalStrings(
          row.ledgerNetBaseAmount,
          baseAmt,
          4,
        );
      }

      // Accumulate payment subledger totals
      for (const pay of payments) {
        const row = getOrInit(pay);
        if (pay.isReversedAsOf) {
          row.reversedPaymentsTotal = addDecimalStrings(
            row.reversedPaymentsTotal,
            pay.amount,
            4,
          );
          continue;
        }
        row.postedPaymentsTotal = addDecimalStrings(
          row.postedPaymentsTotal,
          pay.amount,
          4,
        );
        row.allocatedPaymentsTotal = addDecimalStrings(
          row.allocatedPaymentsTotal,
          pay.asOfAllocatedAmount,
          4,
        );
        row.unallocatedCreditTotal = addDecimalStrings(
          row.unallocatedCreditTotal,
          pay.asOfUnallocatedAmount,
          4,
        );
        const payCheck = subtractDecimalStrings(
          pay.amount,
          addDecimalStrings(
            pay.asOfAllocatedAmount,
            pay.asOfUnallocatedAmount,
            4,
          ),
          4,
        );
        row.paymentAllocationCheckDiscrepancy = addDecimalStrings(
          row.paymentAllocationCheckDiscrepancy,
          payCheck,
          4,
        );
      }

      // Finalize variances
      // Note: On base-currency bridge, historical invoice-rate carrying base equals
      //   ledgerNetBaseAmount - realizedFxGainLossBase
      // because realizedFxGainLossBase = invoiceBaseAtInvoiceRate - invoiceBaseAtPaymentRate,
      // so:
      //   (invBase - payBase) - (invBase - payBase) -> wait:
      //   ledgerNetBaseAmount = invBaseTotal - payBaseAtPaymentRate
      //   realizedFxGainLossBase = settledInvBaseAtInvoiceRate - payBaseAtPaymentRate
      //   Therefore: ledgerNetBaseAmount - realizedFxGainLossBase
      //            = invBaseTotal - settledInvBaseAtInvoiceRate
      //            = invoiceBaseCarryingTotal!
      const rows = Array.from(bySupCur.values())
        .map((r) => {
          const discrepancyAmount = subtractDecimalStrings(
            r.invoiceOutstandingTotal,
            r.ledgerNetAmount,
            4,
          );
          const reconciledBaseTotal = subtractDecimalStrings(
            r.ledgerNetBaseAmount,
            r.realizedFxGainLossBase,
            4,
          );
          const baseDiscrepancyAmount = subtractDecimalStrings(
            r.invoiceBaseCarryingTotal,
            reconciledBaseTotal,
            4,
          );
          // Allow zero discrepancy on tx currency, base bridge, and payment allocation equation
          const isReconciled =
            compareDecimalStrings(discrepancyAmount, "0.0000", 4) === 0 &&
            compareDecimalStrings(baseDiscrepancyAmount, "0.0000", 4) === 0 &&
            compareDecimalStrings(
              r.paymentAllocationCheckDiscrepancy,
              "0.0000",
              4,
            ) === 0;

          return {
            ...r,
            discrepancyAmount,
            reconciledBaseTotal,
            baseDiscrepancyAmount,
            isReconciled,
          };
        })
        .sort((a, b) => {
          const nameCmp = a.supplierName.localeCompare(b.supplierName);
          if (nameCmp !== 0) return nameCmp;
          const supCmp = a.supplierId.localeCompare(b.supplierId);
          if (supCmp !== 0) return supCmp;
          return a.currencyCode.localeCompare(b.currencyCode);
        });

      return {
        asOfDate: formatUtcIsoDate(asOfDate),
        allReconciled: rows.every((r) => r.isReconciled),
        totalLedgerEntriesInspected: ledgerEntries.length,
        rows,
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
}
