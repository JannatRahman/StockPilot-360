import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import {
  assertFinancePermission,
  type VerifiedFinanceActor,
} from "./auth";
import {
  addDecimalStrings,
  compareDecimalStrings,
  multiplyDecimalStringsHalfUp,
  parseScaledDecimal,
  subtractDecimalStrings,
} from "./decimal";
import { FinanceServiceError } from "./errors";
import {
  PostgresFxRateProvider,
  type FxRateProvider,
} from "./fx-provider";
import { computeAllocationSettlementFx } from "./payment-math";
import { resolveOpenAccountingPeriod } from "./period-guard";

export type SupplierPaymentMethodInput =
  | "BANK_TRANSFER"
  | "CASH"
  | "CHEQUE"
  | "MOBILE_FINANCIAL_SERVICE";

export interface CreateSupplierPaymentInput {
  supplierId: string;
  paymentNumber: string;
  currencyCode: string;
  amount: string;
  paymentMethod: SupplierPaymentMethodInput;
  paymentReference: string;
  paymentDate: string; // YYYY-MM-DD
  notes?: string | null;
  idempotencyKey?: string;
}

export interface AllocationLineInput {
  invoiceId: string;
  paymentCurrencyAmount: string;
  invoiceCurrencyAmount?: string;
}

function parseUtcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

function actorRoleLabel(actor: VerifiedFinanceActor): string {
  return actor.roleKeys.join(",") || "MEMBER";
}

export async function listSupplierPayments(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: {
    supplierId?: string | null;
    currencyCode?: string | null;
    status?: string | null;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertFinancePermission(actor, "SUPPLIER_PAYMENT_READ");

  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));

  const where: Prisma.SupplierPaymentWhereInput = {
    organizationId: actor.organizationId,
  };
  if (options.supplierId) where.supplierId = options.supplierId;
  if (options.currencyCode) where.currencyCode = options.currencyCode.toUpperCase();
  if (
    options.status &&
    ["DRAFT", "POSTED", "REVERSED", "CANCELLED"].includes(options.status)
  ) {
    where.status = options.status as "DRAFT" | "POSTED" | "REVERSED" | "CANCELLED";
  }

  const items = await prisma.supplierPayment.findMany({
    where,
    include: {
      supplier: { select: { id: true, code: true, name: true } },
      allocations: {
        include: {
          invoice: {
            select: { id: true, invoiceNumber: true, currencyCode: true, outstandingAmount: true },
          },
        },
        orderBy: { allocatedAt: "asc" },
      },
      reversal: true,
    },
    orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  const total = await prisma.supplierPayment.count({ where });

  return { items, total, page, pageSize };
}

export async function getSupplierPaymentById(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  paymentId: string,
) {
  assertFinancePermission(actor, "SUPPLIER_PAYMENT_READ");

  const payment = await prisma.supplierPayment.findUnique({
    where: {
      organizationId_id: {
        organizationId: actor.organizationId,
        id: paymentId,
      },
    },
    include: {
      supplier: true,
      allocations: {
        include: {
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              currencyCode: true,
              totalAmount: true,
              outstandingAmount: true,
            },
          },
        },
        orderBy: { allocatedAt: "asc" },
      },
      reversal: true,
    },
  });

  if (!payment) {
    throw new FinanceServiceError(
      404,
      "PAYMENT_NOT_FOUND",
      "Supplier payment not found in your organization.",
    );
  }
  return payment;
}

export async function getUnallocatedSupplierCredits(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  supplierId?: string,
) {
  assertFinancePermission(actor, "SUPPLIER_PAYMENT_READ");

  const postedWithCredit = await prisma.supplierPayment.findMany({
    where: {
      organizationId: actor.organizationId,
      status: "POSTED",
      unallocatedAmount: { gt: 0 },
      ...(supplierId ? { supplierId } : {}),
    },
    include: {
      supplier: { select: { id: true, code: true, name: true } },
    },
    orderBy: [{ paymentDate: "asc" }, { id: "asc" }],
  });

  // Never combine balances across currencies — group strictly by (supplierId, currencyCode)
  const grouped = new Map<
    string,
    {
      supplierId: string;
      supplierName: string;
      currencyCode: string;
      totalUnallocatedCredit: string;
      paymentCount: number;
    }
  >();

  for (const p of postedWithCredit) {
    const key = `${p.supplierId}::${p.currencyCode}`;
    const existing = grouped.get(key);
    const creditStr = p.unallocatedAmount.toString();
    if (existing) {
      existing.totalUnallocatedCredit = addDecimalStrings(
        existing.totalUnallocatedCredit,
        creditStr,
        4,
      );
      existing.paymentCount += 1;
    } else {
      grouped.set(key, {
        supplierId: p.supplierId,
        supplierName: p.supplier.name,
        currencyCode: p.currencyCode,
        totalUnallocatedCredit: addDecimalStrings("0", creditStr, 4),
        paymentCount: 1,
      });
    }
  }

  return {
    payments: postedWithCredit,
    totalsBySupplierAndCurrency: Array.from(grouped.values()),
  };
}

export async function createSupplierPaymentDraft(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  input: CreateSupplierPaymentInput,
) {
  assertFinancePermission(actor, "SUPPLIER_PAYMENT_WRITE", { isMutation: true });

  if (!input.paymentReference.trim()) {
    throw new FinanceServiceError(
      400,
      "PAYMENT_REFERENCE_REQUIRED",
      "Payment reference is required.",
    );
  }
  if (parseScaledDecimal(input.amount, 4) <= BigInt(0)) {
    throw new FinanceServiceError(
      400,
      "INVALID_PAYMENT_AMOUNT",
      "Payment amount must be greater than zero.",
    );
  }

  if (input.idempotencyKey) {
    const existing = await prisma.supplierPayment.findUnique({
      where: {
        organizationId_idempotencyKey: {
          organizationId: actor.organizationId,
          idempotencyKey: input.idempotencyKey,
        },
      },
    });
    if (existing) {
      return existing;
    }
  }

  const paymentDate = parseUtcDate(input.paymentDate);

  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.findUnique({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: input.supplierId,
        },
      },
    });
    if (!supplier) {
      throw new FinanceServiceError(
        404,
        "SUPPLIER_NOT_FOUND",
        "Supplier not found in your organization.",
      );
    }

    const currency = await tx.currency.findUnique({
      where: { code: input.currencyCode.toUpperCase() },
    });
    if (!currency || !currency.isActive) {
      throw new FinanceServiceError(
        400,
        "INVALID_CURRENCY",
        `Currency ${input.currencyCode} is not active or supported.`,
      );
    }

    const period = await resolveOpenAccountingPeriod(
      tx,
      actor.organizationId,
      paymentDate,
    );

    const payment = await tx.supplierPayment.create({
      data: {
        organizationId: actor.organizationId,
        supplierId: supplier.id,
        paymentNumber: input.paymentNumber.trim(),
        currencyCode: currency.code,
        amount: input.amount,
        allocatedAmount: "0.0000",
        unallocatedAmount: input.amount,
        paymentMethod: input.paymentMethod,
        paymentReference: input.paymentReference.trim(),
        paymentDate,
        periodId: period?.id ?? null,
        status: "DRAFT",
        notes: input.notes ?? null,
        idempotencyKey: input.idempotencyKey ?? null,
        createdByUserId: actor.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actorRoleLabel(actor),
        action: "CREATE",
        resourceType: "SupplierPayment",
        resourceId: payment.id,
        status: "SUCCESS",
        metadata: {
          paymentNumber: payment.paymentNumber,
          currencyCode: payment.currencyCode,
          amount: payment.amount.toString(),
          paymentMethod: payment.paymentMethod,
          paymentReference: payment.paymentReference,
        },
      },
    });

    return payment;
  });
}

export async function postSupplierPayment(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  paymentId: string,
  deps: { fxProvider?: FxRateProvider } = {},
) {
  assertFinancePermission(actor, "SUPPLIER_PAYMENT_POST", { isMutation: true });

  const fxProvider = deps.fxProvider ?? new PostgresFxRateProvider(prisma);

  return prisma.$transaction(async (tx) => {
    // Row-level lock on SupplierPayment
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "SupplierPayment"
      WHERE "organizationId" = ${actor.organizationId} AND "id" = ${paymentId}
      FOR UPDATE
    `;
    if (locked.length === 0) {
      throw new FinanceServiceError(
        404,
        "PAYMENT_NOT_FOUND",
        "Supplier payment not found in your organization.",
      );
    }

    const payment = await tx.supplierPayment.findUniqueOrThrow({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: paymentId,
        },
      },
    });

    if (payment.status === "POSTED") {
      return { payment, alreadyPosted: true };
    }
    if (payment.status !== "DRAFT") {
      throw new FinanceServiceError(
        422,
        "INVALID_STATUS_TRANSITION",
        `Only DRAFT payments can be posted (current status: ${payment.status}).`,
      );
    }

    const period = await resolveOpenAccountingPeriod(
      tx,
      actor.organizationId,
      payment.paymentDate,
    );

    const org = await tx.organization.findUniqueOrThrow({
      where: { id: actor.organizationId },
      select: { baseCurrencyCode: true, baseCurrencyLockedAt: true },
    });
    const baseCurrencyCode = org.baseCurrencyCode ?? payment.currencyCode;

    // Snapshot payment FX rate at POSTED
    const fx = await fxProvider.resolveRate({
      organizationId: actor.organizationId,
      fromCurrencyCode: payment.currencyCode,
      toCurrencyCode: baseCurrencyCode,
      asOfDate: payment.paymentDate,
    });

    const baseAmount = multiplyDecimalStringsHalfUp(
      payment.amount.toString(),
      fx.rate,
      4,
      8,
      4,
    );

    const now = new Date();
    const posted = await tx.supplierPayment.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: payment.id,
        },
      },
      data: {
        status: "POSTED",
        fxRate: fx.rate,
        fxRateDate: fx.rateDate,
        fxRateCarriedForward: fx.carriedForward,
        fxRateSnapshotAt: now,
        baseAmount,
        postedByUserId: actor.userId,
        postedAt: now,
        periodId: period?.id ?? payment.periodId,
      },
    });

    if (!org.baseCurrencyLockedAt) {
      await tx.organization.update({
        where: { id: actor.organizationId },
        data: { baseCurrencyLockedAt: now },
      });
    }

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actorRoleLabel(actor),
        action: "POST",
        resourceType: "SupplierPayment",
        resourceId: payment.id,
        status: "SUCCESS",
        metadata: {
          fxRate: fx.rate,
          fxRateDate: fx.rateDate.toISOString().slice(0, 10),
          fxRateCarriedForward: fx.carriedForward,
          baseAmount,
        },
      },
    });

    return { payment: posted, alreadyPosted: false };
  });
}

export async function allocateSupplierPayment(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  paymentId: string,
  allocations: AllocationLineInput[],
  idempotencyKey?: string,
) {
  assertFinancePermission(actor, "SUPPLIER_PAYMENT_WRITE", { isMutation: true });

  if (allocations.length === 0) {
    throw new FinanceServiceError(
      400,
      "EMPTY_ALLOCATIONS",
      "At least one invoice allocation line is required.",
    );
  }

  return prisma.$transaction(async (tx) => {
    // Idempotency replay guard for the allocation batch
    if (idempotencyKey) {
      const replayCheck = await tx.paymentAllocation.findMany({
        where: {
          organizationId: actor.organizationId,
          paymentId,
          idempotencyKey: { startsWith: `${idempotencyKey}:` },
        },
        orderBy: { allocatedAt: "asc" },
      });
      if (replayCheck.length > 0) {
        const payment = await tx.supplierPayment.findUniqueOrThrow({
          where: {
            organizationId_id: {
              organizationId: actor.organizationId,
              id: paymentId,
            },
          },
        });
        return {
          payment,
          allocations: replayCheck,
          idempotentReplay: true,
        };
      }
    }

    // 1. Lock SupplierPayment row first
    const lockedPayment = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "SupplierPayment"
      WHERE "organizationId" = ${actor.organizationId} AND "id" = ${paymentId}
      FOR UPDATE
    `;
    if (lockedPayment.length === 0) {
      throw new FinanceServiceError(
        404,
        "PAYMENT_NOT_FOUND",
        "Supplier payment not found in your organization.",
      );
    }

    const payment = await tx.supplierPayment.findUniqueOrThrow({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: paymentId,
        },
      },
    });

    if (payment.status !== "POSTED" || !payment.fxRate) {
      throw new FinanceServiceError(
        422,
        "PAYMENT_NOT_POSTED",
        `Only POSTED payments can be allocated (current status: ${payment.status}).`,
      );
    }

    // 2. Lock ALL target SupplierInvoice rows in deterministic ID order (deadlock prevention!)
    const sortedInvoiceIds = [...new Set(allocations.map((a) => a.invoiceId))].sort();
    for (const invId of sortedInvoiceIds) {
      const lockedInv = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "SupplierInvoice"
        WHERE "organizationId" = ${actor.organizationId} AND "id" = ${invId}
        FOR UPDATE
      `;
      if (lockedInv.length === 0) {
        throw new FinanceServiceError(
          404,
          "INVOICE_NOT_FOUND",
          `Supplier invoice ${invId} not found in your organization.`,
        );
      }
    }

    const invoices = await tx.supplierInvoice.findMany({
      where: {
        organizationId: actor.organizationId,
        id: { in: sortedInvoiceIds },
      },
    });
    const invoiceById = new Map(invoices.map((i) => [i.id, i]));

    // 3. Validate total payment allocation does not exceed unallocatedAmount
    let totalNewPayAlloc = "0.0000";
    for (const line of allocations) {
      if (parseScaledDecimal(line.paymentCurrencyAmount, 4) <= BigInt(0)) {
        throw new FinanceServiceError(
          400,
          "INVALID_ALLOCATION_AMOUNT",
          "Allocation amount must be greater than zero.",
        );
      }
      totalNewPayAlloc = addDecimalStrings(
        totalNewPayAlloc,
        line.paymentCurrencyAmount,
        4,
      );
    }

    if (
      compareDecimalStrings(
        totalNewPayAlloc,
        payment.unallocatedAmount.toString(),
        4,
      ) > 0
    ) {
      throw new FinanceServiceError(
        422,
        "PAYMENT_OVER_ALLOCATION",
        `Total allocation (${totalNewPayAlloc} ${payment.currencyCode}) exceeds unallocated payment credit (${payment.unallocatedAmount.toString()} ${payment.currencyCode}).`,
      );
    }

    // 4. Process each allocation atomically
    const runningInvoiceOutstanding = new Map<string, string>();
    const runningInvoiceSettled = new Map<string, string>();
    for (const inv of invoices) {
      runningInvoiceOutstanding.set(inv.id, inv.outstandingAmount.toString());
      runningInvoiceSettled.set(inv.id, inv.settledAmount.toString());
    }

    const createdAllocations = [];
    for (let i = 0; i < allocations.length; i++) {
      const line = allocations[i];
      const inv = invoiceById.get(line.invoiceId)!;

      if (inv.supplierId !== payment.supplierId) {
        throw new FinanceServiceError(
          422,
          "SUPPLIER_MISMATCH",
          `Invoice ${inv.invoiceNumber} does not belong to the same supplier as this payment.`,
        );
      }
      if (inv.status !== "APPROVED" && inv.status !== "POSTED") {
        throw new FinanceServiceError(
          422,
          "INVOICE_NOT_PAYABLE",
          `Invoice ${inv.invoiceNumber} must be APPROVED or POSTED before allocation (current status: ${inv.status}).`,
        );
      }
      if (!inv.fxRate) {
        throw new FinanceServiceError(
          422,
          "FX_RATE_MISSING",
          `Invoice ${inv.invoiceNumber} has no snapshotted FX rate.`,
        );
      }

      if (
        payment.currencyCode.toUpperCase() !== inv.currencyCode.toUpperCase() &&
        !line.invoiceCurrencyAmount
      ) {
        throw new FinanceServiceError(
          400,
          "CROSS_CURRENCY_AMOUNT_REQUIRED",
          `Cross-currency allocation (${payment.currencyCode}→${inv.currencyCode}) requires explicit invoiceCurrencyAmount.`,
        );
      }

      const fxCalc = computeAllocationSettlementFx({
        paymentCurrency: payment.currencyCode,
        invoiceCurrency: inv.currencyCode,
        paymentFxRate: payment.fxRate.toString(),
        invoiceFxRate: inv.fxRate.toString(),
        paymentCurrencyAmount: line.paymentCurrencyAmount,
        invoiceCurrencyAmount: line.invoiceCurrencyAmount,
      });

      const currentOut = runningInvoiceOutstanding.get(inv.id)!;
      if (compareDecimalStrings(fxCalc.invoiceCurrencyAmount, currentOut, 4) > 0) {
        throw new FinanceServiceError(
          422,
          "INVOICE_OVER_SETTLEMENT",
          `Allocation (${fxCalc.invoiceCurrencyAmount} ${inv.currencyCode}) exceeds outstanding balance (${currentOut} ${inv.currencyCode}) on invoice ${inv.invoiceNumber}.`,
        );
      }

      const nextOut = subtractDecimalStrings(
        currentOut,
        fxCalc.invoiceCurrencyAmount,
        4,
      );
      const nextSettled = addDecimalStrings(
        runningInvoiceSettled.get(inv.id)!,
        fxCalc.invoiceCurrencyAmount,
        4,
      );
      runningInvoiceOutstanding.set(inv.id, nextOut);
      runningInvoiceSettled.set(inv.id, nextSettled);

      const allocRecord = await tx.paymentAllocation.create({
        data: {
          organizationId: actor.organizationId,
          paymentId: payment.id,
          invoiceId: inv.id,
          paymentCurrencyAmount: fxCalc.paymentCurrencyAmount,
          invoiceCurrencyAmount: fxCalc.invoiceCurrencyAmount,
          settlementFxRate: fxCalc.settlementFxRate,
          invoiceBaseAtInvoiceRate: fxCalc.invoiceBaseAtInvoiceRate,
          invoiceBaseAtPaymentRate: fxCalc.invoiceBaseAtPaymentRate,
          realizedFxGainLossBase: fxCalc.realizedFxGainLossBase,
          allocatedByUserId: actor.userId,
          idempotencyKey: idempotencyKey ? `${idempotencyKey}:${i}` : null,
        },
      });
      createdAllocations.push(allocRecord);

      await tx.apLedgerEntry.create({
        data: {
          organizationId: actor.organizationId,
          supplierId: payment.supplierId,
          currencyCode: inv.currencyCode,
          entryType: "PAYMENT_ALLOCATION",
          sourceType: "PAYMENT_ALLOCATION",
          sourceId: allocRecord.id,
          amount: `-${fxCalc.invoiceCurrencyAmount}`,
          baseAmount: `-${fxCalc.invoiceBaseAtPaymentRate}`,
          fxRate: fxCalc.settlementFxRate,
          businessDate: payment.paymentDate,
          periodId: payment.periodId,
        },
      });
    }

    // 5. Persist updated invoices & payment balances
    for (const inv of invoices) {
      await tx.supplierInvoice.update({
        where: {
          organizationId_id: {
            organizationId: actor.organizationId,
            id: inv.id,
          },
        },
        data: {
          settledAmount: runningInvoiceSettled.get(inv.id)!,
          outstandingAmount: runningInvoiceOutstanding.get(inv.id)!,
        },
      });
    }

    const updatedPayment = await tx.supplierPayment.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: payment.id,
        },
      },
      data: {
        allocatedAmount: addDecimalStrings(
          payment.allocatedAmount.toString(),
          totalNewPayAlloc,
          4,
        ),
        unallocatedAmount: subtractDecimalStrings(
          payment.unallocatedAmount.toString(),
          totalNewPayAlloc,
          4,
        ),
      },
    });

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actorRoleLabel(actor),
        action: "ALLOCATE",
        resourceType: "SupplierPayment",
        resourceId: payment.id,
        status: "SUCCESS",
        metadata: {
          allocationCount: createdAllocations.length,
          totalAllocated: totalNewPayAlloc,
          remainingUnallocated: updatedPayment.unallocatedAmount.toString(),
        },
      },
    });

    return {
      payment: updatedPayment,
      allocations: createdAllocations,
      idempotentReplay: false,
    };
  });
}

export async function reverseSupplierPayment(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  paymentId: string,
  input: { reason: string; reversalDate?: string },
) {
  assertFinancePermission(actor, "SUPPLIER_PAYMENT_REVERSE", { isMutation: true });

  if (!input.reason.trim()) {
    throw new FinanceServiceError(
      400,
      "REVERSAL_REASON_REQUIRED",
      "A reversal reason is required for full payment reversal.",
    );
  }

  return prisma.$transaction(async (tx) => {
    // 1. Lock payment
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "SupplierPayment"
      WHERE "organizationId" = ${actor.organizationId} AND "id" = ${paymentId}
      FOR UPDATE
    `;
    if (locked.length === 0) {
      throw new FinanceServiceError(
        404,
        "PAYMENT_NOT_FOUND",
        "Supplier payment not found in your organization.",
      );
    }

    const payment = await tx.supplierPayment.findUniqueOrThrow({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: paymentId,
        },
      },
      include: {
        allocations: { where: { reversedAt: null } },
        reversal: true,
      },
    });

    if (payment.status === "REVERSED" || payment.reversal) {
      throw new FinanceServiceError(
        409,
        "PAYMENT_ALREADY_REVERSED",
        "This payment has already been reversed.",
      );
    }
    if (payment.status !== "POSTED") {
      throw new FinanceServiceError(
        422,
        "INVALID_STATUS_TRANSITION",
        `Only POSTED payments can be reversed (current status: ${payment.status}).`,
      );
    }

    const reversalDate = input.reversalDate
      ? parseUtcDate(input.reversalDate)
      : payment.paymentDate;
    const period = await resolveOpenAccountingPeriod(
      tx,
      actor.organizationId,
      reversalDate,
    );

    // 2. Lock affected invoices in deterministic order
    const invoiceIds = [
      ...new Set(payment.allocations.map((a) => a.invoiceId)),
    ].sort();
    for (const invId of invoiceIds) {
      await tx.$queryRaw`
        SELECT "id" FROM "SupplierInvoice"
        WHERE "organizationId" = ${actor.organizationId} AND "id" = ${invId}
        FOR UPDATE
      `;
    }

    // 3. Create immutable PaymentReversal (DB unique guard on organizationId + paymentId)
    const now = new Date();
    const reversal = await tx.paymentReversal.create({
      data: {
        organizationId: actor.organizationId,
        paymentId: payment.id,
        reversalNumber: `REV-${payment.paymentNumber}`,
        reversalDate,
        periodId: period?.id ?? null,
        reason: input.reason.trim(),
        reversedByUserId: actor.userId,
        reversedAt: now,
      },
    });

    // 4. Reverse every active allocation & restore affected invoice balances
    const affectedInvoices = await tx.supplierInvoice.findMany({
      where: {
        organizationId: actor.organizationId,
        id: { in: invoiceIds },
      },
    });
    const invSettled = new Map(
      affectedInvoices.map((i) => [i.id, i.settledAmount.toString()]),
    );
    const invOutstanding = new Map(
      affectedInvoices.map((i) => [i.id, i.outstandingAmount.toString()]),
    );

    for (const alloc of payment.allocations) {
      await tx.paymentAllocation.update({
        where: {
          organizationId_id: {
            organizationId: actor.organizationId,
            id: alloc.id,
          },
        },
        data: {
          reversedAt: now,
          reversalId: reversal.id,
        },
      });

      const restoreInvAmt = alloc.invoiceCurrencyAmount.toString();
      invSettled.set(
        alloc.invoiceId,
        subtractDecimalStrings(invSettled.get(alloc.invoiceId)!, restoreInvAmt, 4),
      );
      invOutstanding.set(
        alloc.invoiceId,
        addDecimalStrings(invOutstanding.get(alloc.invoiceId)!, restoreInvAmt, 4),
      );

      await tx.apLedgerEntry.create({
        data: {
          organizationId: actor.organizationId,
          supplierId: payment.supplierId,
          currencyCode:
            affectedInvoices.find((i) => i.id === alloc.invoiceId)!.currencyCode,
          entryType: "ALLOCATION_REVERSAL",
          sourceType: "PAYMENT_REVERSAL",
          sourceId: `${reversal.id}:${alloc.id}`,
          amount: restoreInvAmt,
          baseAmount: alloc.invoiceBaseAtPaymentRate.toString(),
          fxRate: alloc.settlementFxRate.toString(),
          businessDate: reversalDate,
          periodId: period?.id ?? null,
        },
      });
    }

    for (const inv of affectedInvoices) {
      await tx.supplierInvoice.update({
        where: {
          organizationId_id: {
            organizationId: actor.organizationId,
            id: inv.id,
          },
        },
        data: {
          settledAmount: invSettled.get(inv.id)!,
          outstandingAmount: invOutstanding.get(inv.id)!,
        },
      });
    }

    // 5. Mark payment REVERSED while preserving original amount & DB check (allocated + unallocated = amount)
    const reversedPayment = await tx.supplierPayment.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: payment.id,
        },
      },
      data: {
        status: "REVERSED",
        allocatedAmount: "0.0000",
        unallocatedAmount: payment.amount,
      },
    });

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actorRoleLabel(actor),
        action: "REVERSE",
        resourceType: "SupplierPayment",
        resourceId: payment.id,
        status: "SUCCESS",
        reason: input.reason.trim(),
        metadata: {
          reversalId: reversal.id,
          reversedAllocations: payment.allocations.length,
        },
      },
    });

    return {
      payment: reversedPayment,
      reversal,
      reversedAllocationCount: payment.allocations.length,
    };
  });
}
