import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import {
  assertFinancePermission,
  FinanceAuthError,
  type VerifiedFinanceActor,
} from "./auth";
import {
  calculateInvoiceAdjustmentImpact,
  type OverCreditPolicy,
} from "./credit-policy";
import {
  compareDecimalStrings,
  formatScaledDecimal,
  multiplyDecimalStringsHalfUp,
  parseScaledDecimal,
} from "./decimal";
import { FinanceServiceError } from "./errors";
import {
  PostgresFxRateProvider,
  type FxRateProvider,
} from "./fx-provider";
import {
  calculateSupplierInvoiceTotals,
  computeVariancePercent,
  normalizeInvoiceNumber,
  type DiscountTypeInput,
  type TaxModeInput,
} from "./invoice-math";
import { resolveOpenAccountingPeriod } from "./period-guard";

export interface ReceiptAllocationInput {
  grnItemId: string;
  allocatedQty: string;
  allocatedAmount?: string;
}

export interface InvoiceItemInput {
  productId?: string | null;
  poItemId?: string | null;
  description: string;
  quantity: string;
  unitPrice: string;
  discountType?: DiscountTypeInput | null;
  discountValue?: string | null;
  taxRate?: string;
  receiptAllocations?: ReceiptAllocationInput[];
}

export interface CreateSupplierInvoiceInput {
  supplierId: string;
  invoiceNumber: string;
  isNonPo?: boolean;
  currencyCode: string;
  taxMode?: TaxModeInput;
  invoiceDiscountType?: DiscountTypeInput | null;
  invoiceDiscountValue?: string | null;
  invoiceDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  purchaseOrderIds?: string[];
  notes?: string | null;
  idempotencyKey?: string;
  items: InvoiceItemInput[];
}

function parseUtcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

function actorRoleLabel(actor: VerifiedFinanceActor): string {
  return actor.roleKeys.join(",") || "MEMBER";
}

async function computeRequiredApprovers(
  tx: Prisma.TransactionClient,
  organizationId: string,
  baseEstimate: string,
  isNonPo: boolean,
  hasVariance: boolean,
): Promise<{ requiredApproversCount: number; requiresExceptionApproval: boolean }> {
  const requiresExceptionApproval = isNonPo || hasVariance;
  const thresholds = await tx.invoiceApprovalThreshold.findMany({
    where: { organizationId, isActive: true },
    orderBy: { minBaseAmount: "asc" },
  });

  let requiredApproversCount = 1;
  for (const t of thresholds) {
    const meetsMin =
      compareDecimalStrings(baseEstimate, t.minBaseAmount.toString(), 4) >= 0;
    const meetsMax =
      t.maxBaseAmount === null ||
      compareDecimalStrings(baseEstimate, t.maxBaseAmount.toString(), 4) <= 0;
    if (!meetsMin || !meetsMax) continue;

    if (t.appliesToNonPo && !isNonPo) continue;
    if (t.appliesToVariance && !hasVariance) continue;
    if (t.requiredApprovers > requiredApproversCount) {
      requiredApproversCount = t.requiredApprovers;
    }
  }

  return { requiredApproversCount, requiresExceptionApproval };
}

export async function listSupplierInvoices(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  options: {
    search?: string | null;
    status?: string | null;
    supplierId?: string | null;
    currencyCode?: string | null;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertFinancePermission(actor, "SUPPLIER_INVOICE_READ");

  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));

  const where: Prisma.SupplierInvoiceWhereInput = {
    organizationId: actor.organizationId,
  };
  if (options.supplierId) where.supplierId = options.supplierId;
  if (options.currencyCode) where.currencyCode = options.currencyCode.toUpperCase();
  if (
    options.status &&
    ["DRAFT", "SUBMITTED", "APPROVED", "POSTED", "CANCELLED"].includes(options.status)
  ) {
    where.status = options.status as "DRAFT" | "SUBMITTED" | "APPROVED" | "POSTED" | "CANCELLED";
  }
  if (options.search?.trim()) {
    const q = options.search.trim();
    where.OR = [
      { invoiceNumber: { contains: q, mode: "insensitive" } },
      { normalizedInvoiceNumber: { contains: normalizeInvoiceNumber(q) } },
      { supplier: { name: { contains: q, mode: "insensitive" } } },
    ];
  }

  const items = await prisma.supplierInvoice.findMany({
    where,
    include: {
      supplier: { select: { id: true, code: true, name: true } },
      items: true,
      purchaseOrders: { select: { purchaseOrderId: true } },
      approvals: { orderBy: [{ submissionRound: "desc" }, { decidedAt: "asc" }] },
      adjustments: { orderBy: { createdAt: "desc" } },
    },
    orderBy: [{ invoiceDate: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  const total = await prisma.supplierInvoice.count({ where });

  return { items, total, page, pageSize };
}

export async function getSupplierInvoiceById(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  invoiceId: string,
) {
  assertFinancePermission(actor, "SUPPLIER_INVOICE_READ");

  const invoice = await prisma.supplierInvoice.findUnique({
    where: {
      organizationId_id: {
        organizationId: actor.organizationId,
        id: invoiceId,
      },
    },
    include: {
      supplier: true,
      items: {
        include: { receiptAllocations: true },
      },
      purchaseOrders: { include: { purchaseOrder: true } },
      approvals: { orderBy: [{ submissionRound: "asc" }, { decidedAt: "asc" }] },
      adjustments: { orderBy: { createdAt: "asc" } },
    },
  });

  if (!invoice) {
    throw new FinanceServiceError(
      404,
      "INVOICE_NOT_FOUND",
      "Supplier invoice not found in your organization.",
    );
  }
  return invoice;
}

export async function createSupplierInvoice(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  input: CreateSupplierInvoiceInput,
  deps: { fxProvider?: FxRateProvider } = {},
) {
  assertFinancePermission(actor, "SUPPLIER_INVOICE_WRITE", { isMutation: true });

  const normalizedNumber = normalizeInvoiceNumber(input.invoiceNumber);
  if (!normalizedNumber) {
    throw new FinanceServiceError(
      400,
      "INVALID_INVOICE_NUMBER",
      "Invoice number must contain alphanumeric characters.",
    );
  }

  const invoiceDate = parseUtcDate(input.invoiceDate);
  const dueDate = parseUtcDate(input.dueDate);
  if (dueDate < invoiceDate) {
    throw new FinanceServiceError(
      400,
      "INVALID_DUE_DATE",
      "Due date cannot be earlier than invoice date.",
    );
  }

  // Idempotency shortcut
  if (input.idempotencyKey) {
    const existingByKey = await prisma.supplierInvoice.findUnique({
      where: {
        organizationId_idempotencyKey: {
          organizationId: actor.organizationId,
          idempotencyKey: input.idempotencyKey,
        },
      },
      include: { items: { include: { receiptAllocations: true } }, purchaseOrders: true },
    });
    if (existingByKey) {
      return existingByKey;
    }
  }

  const fxProvider = deps.fxProvider ?? new PostgresFxRateProvider(prisma);

  return prisma.$transaction(async (tx) => {
    const org = await tx.organization.findUnique({
      where: { id: actor.organizationId },
      select: {
        id: true,
        baseCurrencyCode: true,
        invoiceQtyTolerancePct: true,
        invoicePriceTolerancePct: true,
      },
    });
    if (!org) {
      throw new FinanceServiceError(404, "ORG_NOT_FOUND", "Organization not found.");
    }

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

    // Duplicate prevention: (organizationId, supplierId, normalizedInvoiceNumber)
    const duplicate = await tx.supplierInvoice.findUnique({
      where: {
        organizationId_supplierId_normalizedInvoiceNumber: {
          organizationId: actor.organizationId,
          supplierId: supplier.id,
          normalizedInvoiceNumber: normalizedNumber,
        },
      },
    });
    if (duplicate) {
      throw new FinanceServiceError(
        409,
        "DUPLICATE_INVOICE_NUMBER",
        `Duplicate invoice number detected for ${supplier.name}: "${input.invoiceNumber}" matches existing "${duplicate.invoiceNumber}".`,
      );
    }

    // Multi-PO ownership validation
    const uniquePoIds = [...new Set(input.purchaseOrderIds ?? [])];
    const isNonPo = input.isNonPo === true || uniquePoIds.length === 0;
    if (uniquePoIds.length > 0) {
      const foundPos = await tx.purchaseOrder.findMany({
        where: {
          organizationId: actor.organizationId,
          supplierId: supplier.id,
          id: { in: uniquePoIds },
        },
        select: { id: true },
      });
      if (foundPos.length !== uniquePoIds.length) {
        throw new FinanceServiceError(
          400,
          "INVALID_PURCHASE_ORDER",
          "One or more Purchase Orders do not exist for this supplier in your organization.",
        );
      }
    }

    // Exact Decimal calculations (tax after prorated discounts)
    const taxMode: TaxModeInput = input.taxMode ?? "TAX_EXCLUSIVE";
    const totals = calculateSupplierInvoiceTotals({
      taxMode,
      minorUnits: currency.minorUnits,
      invoiceDiscountType: input.invoiceDiscountType ?? null,
      invoiceDiscountValue: input.invoiceDiscountValue ?? null,
      lines: input.items.map((item) => ({
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discountType: item.discountType ?? null,
        discountValue: item.discountValue ?? null,
        taxRate: item.taxRate ?? "0",
      })),
    });

    // Matching & variance checks against PO items and GRN items
    let hasVariance = false;
    const lineMeta: Array<{
      matchedUnitPrice: string | null;
      priceVariancePct: string | null;
      qtyVariancePct: string | null;
    }> = [];

    for (const item of input.items) {
      let matchedUnitPrice: string | null = null;
      let priceVariancePct: string | null = null;
      let qtyVariancePct: string | null = null;

      if (item.poItemId) {
        const poItem = await tx.purchaseOrderItem.findUnique({
          where: {
            organizationId_id: {
              organizationId: actor.organizationId,
              id: item.poItemId,
            },
          },
        });
        if (!poItem) {
          throw new FinanceServiceError(
            400,
            "INVALID_PO_ITEM",
            "Referenced PO item not found in your organization.",
          );
        }
        matchedUnitPrice = poItem.unitPrice.toString();
        priceVariancePct = computeVariancePercent(item.unitPrice, matchedUnitPrice);
        if (
          compareDecimalStrings(
            priceVariancePct,
            org.invoicePriceTolerancePct.toString(),
            4,
          ) > 0
        ) {
          hasVariance = true;
        }
      }

      if (item.receiptAllocations && item.receiptAllocations.length > 0) {
        let totalAllocated = BigInt(0);
        for (const alloc of item.receiptAllocations) {
          const grnItem = await tx.goodsReceivedNoteItem.findUnique({
            where: {
              organizationId_id: {
                organizationId: actor.organizationId,
                id: alloc.grnItemId,
              },
            },
            include: { grn: { select: { supplierId: true, status: true } } },
          });
          if (!grnItem || grnItem.grn.supplierId !== supplier.id) {
            throw new FinanceServiceError(
              400,
              "INVALID_GRN_ITEM",
              "Referenced GRN item does not belong to this supplier and organization.",
            );
          }
          const allocQtyScaled = parseScaledDecimal(alloc.allocatedQty, 4);
          const remainingGrnQty =
            parseScaledDecimal(grnItem.receivedQty.toString(), 4) -
            parseScaledDecimal(grnItem.invoicedQty.toString(), 4);
          if (allocQtyScaled > remainingGrnQty) {
            hasVariance = true;
            const variance = computeVariancePercent(
              alloc.allocatedQty,
              grnItem.receivedQty.toString(),
            );
            qtyVariancePct = variance;
          }
          totalAllocated += allocQtyScaled;
        }

        const invQtyScaled = parseScaledDecimal(item.quantity, 4);
        if (totalAllocated !== invQtyScaled) {
          // Flag variance if allocated GRN qty differs beyond org qty tolerance (default 0%)
          const diffPct = computeVariancePercent(
            formatScaledDecimal(totalAllocated, 4),
            item.quantity,
          );
          qtyVariancePct = diffPct;
          if (
            compareDecimalStrings(
              diffPct,
              org.invoiceQtyTolerancePct.toString(),
              4,
            ) > 0
          ) {
            hasVariance = true;
          }
        }
      }

      lineMeta.push({ matchedUnitPrice, priceVariancePct, qtyVariancePct });
    }

    // Best-effort base estimate for threshold evaluation (actual FX snapshotted at APPROVED)
    let baseEstimate = totals.totalAmount;
    if (org.baseCurrencyCode && org.baseCurrencyCode !== currency.code) {
      try {
        const previewFx = await fxProvider.resolveRate({
          organizationId: actor.organizationId,
          fromCurrencyCode: currency.code,
          toCurrencyCode: org.baseCurrencyCode,
          asOfDate: invoiceDate,
        });
        baseEstimate = multiplyDecimalStringsHalfUp(
          totals.totalAmount,
          previewFx.rate,
          4,
          8,
          4,
        );
      } catch {
        // FX is strictly enforced at APPROVED; allow DRAFT save even if rate pending
      }
    }

    const { requiredApproversCount, requiresExceptionApproval } =
      await computeRequiredApprovers(
        tx,
        actor.organizationId,
        baseEstimate,
        isNonPo,
        hasVariance,
      );

    const period = await resolveOpenAccountingPeriod(
      tx,
      actor.organizationId,
      invoiceDate,
    );

    const invoice = await tx.supplierInvoice.create({
      data: {
        organizationId: actor.organizationId,
        supplierId: supplier.id,
        invoiceNumber: input.invoiceNumber.trim(),
        normalizedInvoiceNumber: normalizedNumber,
        isNonPo,
        currencyCode: currency.code,
        taxMode,
        subtotal: totals.subtotal,
        lineDiscountTotal: totals.lineDiscountTotal,
        invoiceDiscountType: input.invoiceDiscountType ?? null,
        invoiceDiscountValue: input.invoiceDiscountValue ?? null,
        invoiceDiscountTotal: totals.invoiceDiscountTotal,
        taxTotal: totals.taxTotal,
        totalAmount: totals.totalAmount,
        baseTotalAmount: baseEstimate,
        outstandingAmount: totals.totalAmount,
        invoiceDate,
        dueDate,
        periodId: period?.id ?? null,
        status: "DRAFT",
        requiresExceptionApproval,
        requiredApproversCount,
        notes: input.notes ?? null,
        createdByUserId: actor.userId,
        idempotencyKey: input.idempotencyKey ?? null,
      },
    });

    if (uniquePoIds.length > 0) {
      await tx.supplierInvoicePurchaseOrder.createMany({
        data: uniquePoIds.map((poId) => ({
          organizationId: actor.organizationId,
          invoiceId: invoice.id,
          purchaseOrderId: poId,
        })),
      });
    }

    for (let i = 0; i < input.items.length; i++) {
      const item = input.items[i];
      const calc = totals.lines[i];
      const meta = lineMeta[i];

      const createdItem = await tx.supplierInvoiceItem.create({
        data: {
          organizationId: actor.organizationId,
          invoiceId: invoice.id,
          productId: item.productId ?? null,
          poItemId: item.poItemId ?? null,
          description: item.description.trim(),
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discountType: item.discountType ?? null,
          discountValue: item.discountValue ?? null,
          lineDiscountAmount: calc.lineDiscountAmount,
          allocatedInvoiceDiscount: calc.allocatedInvoiceDiscount,
          taxableAmount: calc.taxableAmount,
          taxRate: item.taxRate ?? "0",
          taxAmount: calc.taxAmount,
          lineTotal: calc.lineTotal,
          matchedUnitPrice: meta.matchedUnitPrice,
          priceVariancePct: meta.priceVariancePct,
          qtyVariancePct: meta.qtyVariancePct,
        },
      });

      if (item.receiptAllocations && item.receiptAllocations.length > 0) {
        for (const alloc of item.receiptAllocations) {
          const allocAmt =
            alloc.allocatedAmount ??
            multiplyDecimalStringsHalfUp(alloc.allocatedQty, item.unitPrice, 4, 6, 4);
          await tx.supplierInvoiceReceiptAllocation.create({
            data: {
              organizationId: actor.organizationId,
              invoiceItemId: createdItem.id,
              grnItemId: alloc.grnItemId,
              allocatedQty: alloc.allocatedQty,
              allocatedAmount: allocAmt,
            },
          });
        }
      }
    }

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actorRoleLabel(actor),
        action: "CREATE",
        resourceType: "SupplierInvoice",
        resourceId: invoice.id,
        status: "SUCCESS",
        metadata: {
          invoiceNumber: invoice.invoiceNumber,
          normalizedInvoiceNumber: invoice.normalizedInvoiceNumber,
          supplierId: supplier.id,
          currencyCode: currency.code,
          totalAmount: totals.totalAmount,
          isNonPo,
          requiresExceptionApproval,
          requiredApproversCount,
          matchedPoCount: uniquePoIds.length,
        },
      },
    });

    return tx.supplierInvoice.findUniqueOrThrow({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: invoice.id,
        },
      },
      include: {
        items: { include: { receiptAllocations: true } },
        purchaseOrders: true,
      },
    });
  });
}

export async function submitSupplierInvoice(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  invoiceId: string,
) {
  assertFinancePermission(actor, "SUPPLIER_INVOICE_WRITE", { isMutation: true });

  return prisma.$transaction(async (tx) => {
    const invoice = await tx.supplierInvoice.findUnique({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: invoiceId,
        },
      },
      include: { items: true },
    });
    if (!invoice) {
      throw new FinanceServiceError(404, "INVOICE_NOT_FOUND", "Supplier invoice not found.");
    }
    if (invoice.status !== "DRAFT") {
      throw new FinanceServiceError(
        422,
        "INVALID_STATUS_TRANSITION",
        `Only DRAFT invoices can be submitted (current status: ${invoice.status}).`,
      );
    }
    if (invoice.items.length === 0) {
      throw new FinanceServiceError(
        422,
        "EMPTY_INVOICE_LINES",
        "Cannot submit an invoice with no line items.",
      );
    }

    await resolveOpenAccountingPeriod(tx, actor.organizationId, invoice.invoiceDate);

    const updated = await tx.supplierInvoice.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: invoiceId,
        },
      },
      data: {
        status: "SUBMITTED",
        submittedByUserId: actor.userId,
        submittedAt: new Date(),
      },
    });

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actorRoleLabel(actor),
        action: "SUBMIT",
        resourceType: "SupplierInvoice",
        resourceId: invoice.id,
        status: "SUCCESS",
        metadata: { submissionRound: updated.submissionRound },
      },
    });

    return updated;
  });
}

export async function decideSupplierInvoiceApproval(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  invoiceId: string,
  input: { decision: "APPROVED" | "REJECTED"; comment?: string },
  deps: { fxProvider?: FxRateProvider } = {},
) {
  assertFinancePermission(actor, "SUPPLIER_INVOICE_APPROVE", { isMutation: true });

  const fxProvider = deps.fxProvider ?? new PostgresFxRateProvider(prisma);

  return prisma.$transaction(async (tx) => {
    const invoice = await tx.supplierInvoice.findUnique({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: invoiceId,
        },
      },
      include: {
        items: { include: { receiptAllocations: true } },
        approvals: true,
      },
    });
    if (!invoice) {
      throw new FinanceServiceError(404, "INVOICE_NOT_FOUND", "Supplier invoice not found.");
    }
    if (invoice.status !== "SUBMITTED") {
      throw new FinanceServiceError(
        422,
        "INVALID_STATUS_TRANSITION",
        `Only SUBMITTED invoices can be approved or rejected (current status: ${invoice.status}).`,
      );
    }

    // Separation of Duties (also enforced by DB trigger trg_invoice_approval_sod)
    if (invoice.createdByUserId === actor.userId) {
      await tx.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.userId,
          actorName: actor.name,
          actorRole: actorRoleLabel(actor),
          action: "APPROVE",
          resourceType: "SupplierInvoice",
          resourceId: invoice.id,
          status: "FAILED",
          reason: "Separation of duties violation: creator cannot approve own invoice.",
        },
      });
      throw new FinanceAuthError(
        403,
        "SOD_VIOLATION",
        "Invoice creator cannot approve their own invoice.",
      );
    }

    // Non-PO and over-tolerance invoices require elevated exception approval permission
    if (invoice.requiresExceptionApproval && input.decision === "APPROVED") {
      assertFinancePermission(actor, "SUPPLIER_INVOICE_APPROVE_EXCEPTION", {
        isMutation: true,
      });
    }

    const period = await resolveOpenAccountingPeriod(
      tx,
      actor.organizationId,
      invoice.invoiceDate,
    );

    const existingRoundVotes = invoice.approvals.filter(
      (a) => a.submissionRound === invoice.submissionRound,
    );
    if (existingRoundVotes.some((a) => a.approverUserId === actor.userId)) {
      throw new FinanceServiceError(
        409,
        "ALREADY_DECIDED_THIS_ROUND",
        "You have already recorded an approval decision for this invoice submission round.",
      );
    }

    const approvalRecord = await tx.supplierInvoiceApproval.create({
      data: {
        organizationId: actor.organizationId,
        invoiceId: invoice.id,
        submissionRound: invoice.submissionRound,
        approverUserId: actor.userId,
        approverRole: actorRoleLabel(actor),
        stepNumber: existingRoundVotes.length + 1,
        decision: input.decision,
        isExceptionStep: invoice.requiresExceptionApproval,
        comment: input.comment ?? null,
      },
    });

    if (input.decision === "REJECTED") {
      const rejectedInvoice = await tx.supplierInvoice.update({
        where: {
          organizationId_id: {
            organizationId: actor.organizationId,
            id: invoice.id,
          },
        },
        data: {
          status: "DRAFT",
          submissionRound: invoice.submissionRound + 1,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.userId,
          actorName: actor.name,
          actorRole: actorRoleLabel(actor),
          action: "REJECT",
          resourceType: "SupplierInvoice",
          resourceId: invoice.id,
          status: "SUCCESS",
          reason: input.comment ?? null,
          metadata: {
            rejectedRound: invoice.submissionRound,
            nextRound: rejectedInvoice.submissionRound,
          },
        },
      });

      return { invoice: rejectedInvoice, approval: approvalRecord, apRecognized: false };
    }

    // Check if required distinct approver count for this round is reached
    const distinctApprovers = new Set([
      ...existingRoundVotes
        .filter((a) => a.decision === "APPROVED")
        .map((a) => a.approverUserId),
      actor.userId,
    ]);

    if (distinctApprovers.size < invoice.requiredApproversCount) {
      await tx.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.userId,
          actorName: actor.name,
          actorRole: actorRoleLabel(actor),
          action: "APPROVE_STEP",
          resourceType: "SupplierInvoice",
          resourceId: invoice.id,
          status: "SUCCESS",
          metadata: {
            approvedCount: distinctApprovers.size,
            requiredCount: invoice.requiredApproversCount,
          },
        },
      });
      return { invoice, approval: approvalRecord, apRecognized: false };
    }

    // Final approval reached -> snapshot FX rate + recognize AP liability EXACTLY ONCE
    const org = await tx.organization.findUniqueOrThrow({
      where: { id: actor.organizationId },
      select: { baseCurrencyCode: true, baseCurrencyLockedAt: true },
    });
    const baseCurrencyCode = org.baseCurrencyCode ?? invoice.currencyCode;

    const fx = await fxProvider.resolveRate({
      organizationId: actor.organizationId,
      fromCurrencyCode: invoice.currencyCode,
      toCurrencyCode: baseCurrencyCode,
      asOfDate: invoice.invoiceDate,
    });

    const baseTotalAmount = multiplyDecimalStringsHalfUp(
      invoice.totalAmount.toString(),
      fx.rate,
      4,
      8,
      4,
    );

    const now = new Date();
    const approvedInvoice = await tx.supplierInvoice.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: invoice.id,
        },
      },
      data: {
        status: "APPROVED",
        fxRate: fx.rate,
        fxRateDate: fx.rateDate,
        fxRateCarriedForward: fx.carriedForward,
        fxRateSnapshotAt: now,
        baseTotalAmount,
        outstandingAmount: invoice.totalAmount,
        approvedAt: now,
        periodId: period?.id ?? invoice.periodId,
      },
    });

    // Increment matched GRN item invoicedQty atomically
    for (const line of invoice.items) {
      for (const alloc of line.receiptAllocations) {
        await tx.goodsReceivedNoteItem.update({
          where: {
            organizationId_id: {
              organizationId: actor.organizationId,
              id: alloc.grnItemId,
            },
          },
          data: {
            invoicedQty: { increment: alloc.allocatedQty },
          },
        });
      }
    }

    // EXACT-ONCE AP liability recognition at APPROVED (DB unique guard on org+sourceType+sourceId+entryType)
    await tx.apLedgerEntry.create({
      data: {
        organizationId: actor.organizationId,
        supplierId: invoice.supplierId,
        currencyCode: invoice.currencyCode,
        entryType: "INVOICE_APPROVAL",
        sourceType: "SUPPLIER_INVOICE",
        sourceId: invoice.id,
        amount: invoice.totalAmount,
        baseAmount: baseTotalAmount,
        fxRate: fx.rate,
        businessDate: invoice.invoiceDate,
        periodId: period?.id ?? null,
      },
    });

    // Lock organization base currency after first financial transaction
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
        action: "APPROVE",
        resourceType: "SupplierInvoice",
        resourceId: invoice.id,
        status: "SUCCESS",
        metadata: {
          fxRate: fx.rate,
          fxRateDate: fx.rateDate.toISOString().slice(0, 10),
          fxRateCarriedForward: fx.carriedForward,
          baseTotalAmount,
          apRecognized: true,
        },
      },
    });

    return { invoice: approvedInvoice, approval: approvalRecord, apRecognized: true };
  });
}

export async function postSupplierInvoice(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  invoiceId: string,
  postingDateIso?: string,
) {
  assertFinancePermission(actor, "SUPPLIER_INVOICE_POST", { isMutation: true });

  return prisma.$transaction(async (tx) => {
    const invoice = await tx.supplierInvoice.findUnique({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: invoiceId,
        },
      },
    });
    if (!invoice) {
      throw new FinanceServiceError(404, "INVOICE_NOT_FOUND", "Supplier invoice not found.");
    }

    // Idempotent if already POSTED — NEVER creates a second AP liability
    if (invoice.status === "POSTED") {
      return { invoice, alreadyPosted: true };
    }

    if (invoice.status !== "APPROVED") {
      throw new FinanceServiceError(
        422,
        "INVALID_STATUS_TRANSITION",
        `Only APPROVED invoices can be posted (current status: ${invoice.status}).`,
      );
    }

    const postingDate = postingDateIso ? parseUtcDate(postingDateIso) : invoice.invoiceDate;
    const period = await resolveOpenAccountingPeriod(
      tx,
      actor.organizationId,
      postingDate,
    );

    const postingReference = `POST-${invoice.normalizedInvoiceNumber}`;
    const posted = await tx.supplierInvoice.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: invoice.id,
        },
      },
      data: {
        status: "POSTED",
        postingDate,
        postedByUserId: actor.userId,
        postedAt: new Date(),
        postingReference,
        periodId: period?.id ?? invoice.periodId,
      },
    });

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actorRoleLabel(actor),
        action: "POST",
        resourceType: "SupplierInvoice",
        resourceId: invoice.id,
        status: "SUCCESS",
        metadata: {
          postingReference,
          note: "Posted without duplicate AP liability recognition",
        },
      },
    });

    return { invoice: posted, alreadyPosted: false };
  });
}

export async function cancelSupplierInvoice(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  invoiceId: string,
  reason?: string,
) {
  assertFinancePermission(actor, "SUPPLIER_INVOICE_WRITE", { isMutation: true });

  return prisma.$transaction(async (tx) => {
    const invoice = await tx.supplierInvoice.findUnique({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: invoiceId,
        },
      },
    });
    if (!invoice) {
      throw new FinanceServiceError(404, "INVOICE_NOT_FOUND", "Supplier invoice not found.");
    }
    if (invoice.status === "APPROVED" || invoice.status === "POSTED") {
      throw new FinanceServiceError(
        422,
        "IMMUTABLE_INVOICE",
        `Cannot cancel ${invoice.status} invoice; use a debit/credit adjustment instead.`,
      );
    }
    if (invoice.status === "CANCELLED") {
      return invoice;
    }

    const cancelled = await tx.supplierInvoice.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: invoice.id,
        },
      },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelledByUserId: actor.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actorRoleLabel(actor),
        action: "CANCEL",
        resourceType: "SupplierInvoice",
        resourceId: invoice.id,
        status: "SUCCESS",
        reason: reason ?? null,
      },
    });

    return cancelled;
  });
}

export async function createAndApplyInvoiceAdjustment(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  invoiceId: string,
  input: {
    adjustmentNumber: string;
    type: "DEBIT_NOTE" | "CREDIT_NOTE";
    amount: string;
    reason: string;
    adjustmentDate: string;
    overCreditPolicy?: OverCreditPolicy;
    idempotencyKey?: string;
  },
) {
  assertFinancePermission(actor, "SUPPLIER_INVOICE_ADJUST", { isMutation: true });

  const adjustmentDate = parseUtcDate(input.adjustmentDate);

  return prisma.$transaction(async (tx) => {
    if (input.idempotencyKey) {
      const existing = await tx.supplierInvoiceAdjustment.findUnique({
        where: {
          organizationId_idempotencyKey: {
            organizationId: actor.organizationId,
            idempotencyKey: input.idempotencyKey,
          },
        },
      });
      if (existing) {
        return { adjustment: existing, idempotentReplay: true };
      }
    }

    const invoice = await tx.supplierInvoice.findUnique({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: invoiceId,
        },
      },
    });
    if (!invoice) {
      throw new FinanceServiceError(404, "INVOICE_NOT_FOUND", "Supplier invoice not found.");
    }
    if (invoice.status !== "APPROVED" && invoice.status !== "POSTED") {
      throw new FinanceServiceError(
        422,
        "INVALID_STATUS_TRANSITION",
        `Adjustments apply only to APPROVED or POSTED invoices (current status: ${invoice.status}).`,
      );
    }
    if (!invoice.fxRate) {
      throw new FinanceServiceError(
        422,
        "FX_RATE_MISSING",
        "Invoice has no snapshotted FX rate.",
      );
    }

    const period = await resolveOpenAccountingPeriod(
      tx,
      actor.organizationId,
      adjustmentDate,
    );

    // Decimal-safe over-credit handling (never lets outstandingAmount go negative)
    const impact = calculateInvoiceAdjustmentImpact({
      adjustmentType: input.type,
      amount: input.amount,
      currentOutstanding: invoice.outstandingAmount.toString(),
      currentDebitAdjustmentTotal: invoice.debitAdjustmentTotal.toString(),
      currentCreditAdjustmentTotal: invoice.creditAdjustmentTotal.toString(),
      overCreditPolicy: input.overCreditPolicy ?? "REJECT_OVER_CREDIT",
    });

    const fxRateStr = invoice.fxRate.toString();
    const baseAmount = multiplyDecimalStringsHalfUp(
      input.amount,
      fxRateStr,
      4,
      8,
      4,
    );
    const appliedBaseAmount = multiplyDecimalStringsHalfUp(
      impact.appliedToInvoice,
      fxRateStr,
      4,
      8,
      4,
    );

    const now = new Date();
    const adjustment = await tx.supplierInvoiceAdjustment.create({
      data: {
        organizationId: actor.organizationId,
        invoiceId: invoice.id,
        adjustmentNumber: input.adjustmentNumber.trim(),
        type: input.type,
        currencyCode: invoice.currencyCode,
        fxRate: fxRateStr,
        amount: input.amount,
        baseAmount,
        reason: input.reason.trim(),
        adjustmentDate,
        periodId: period?.id ?? null,
        status: "POSTED",
        createdByUserId: actor.userId,
        postedAt: now,
        idempotencyKey: input.idempotencyKey ?? null,
      },
    });

    const updatedInvoice = await tx.supplierInvoice.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: invoice.id,
        },
      },
      data: {
        debitAdjustmentTotal: impact.newDebitAdjustmentTotal,
        creditAdjustmentTotal: impact.newCreditAdjustmentTotal,
        outstandingAmount: impact.newOutstandingAmount,
      },
    });

    await tx.apLedgerEntry.create({
      data: {
        organizationId: actor.organizationId,
        supplierId: invoice.supplierId,
        currencyCode: invoice.currencyCode,
        entryType:
          input.type === "DEBIT_NOTE" ? "ADJUSTMENT_DEBIT" : "ADJUSTMENT_CREDIT",
        sourceType: "SUPPLIER_INVOICE_ADJUSTMENT",
        sourceId: adjustment.id,
        amount:
          input.type === "DEBIT_NOTE"
            ? impact.appliedToInvoice
            : `-${impact.appliedToInvoice}`,
        baseAmount:
          input.type === "DEBIT_NOTE"
            ? appliedBaseAmount
            : `-${appliedBaseAmount}`,
        fxRate: fxRateStr,
        businessDate: adjustmentDate,
        periodId: period?.id ?? null,
      },
    });

    await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actorRoleLabel(actor),
        action: input.type === "DEBIT_NOTE" ? "DEBIT_ADJUST" : "CREDIT_ADJUST",
        resourceType: "SupplierInvoiceAdjustment",
        resourceId: adjustment.id,
        status: "SUCCESS",
        reason: input.reason.trim(),
        metadata: {
          invoiceId: invoice.id,
          requestedAmount: impact.requestedAmount,
          appliedToInvoice: impact.appliedToInvoice,
          excessSupplierCredit: impact.excessSupplierCredit,
          newOutstandingAmount: impact.newOutstandingAmount,
          policyApplied: impact.policyApplied,
        },
      },
    });

    return {
      adjustment,
      invoice: updatedInvoice,
      impact,
      idempotentReplay: false,
    };
  });
}
