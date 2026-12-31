import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";
import {
  createPurchaseRequisition,
  decidePurchaseRequisition,
  getPurchaseRequisitionById,
  generatePurchaseOrderFromQuotation,
  listPurchaseRequisitions,
  purchaseOrderUnitCostFromQuotation,
  recordSupplierQuotation,
  submitPurchaseRequisition,
  updatePurchaseRequisition,
} from "@/server/modules/procurement/purchase-requisition.service";

const actor: VerifiedFinanceActor = {
  userId: "requester-a", email: "a@example.invalid", name: "Requester", organizationId: "org-a", membershipId: "member-a",
  roleKeys: ["PROCUREMENT_OFFICER"], permissions: new Set(["PURCHASE_REQUISITION_WRITE", "PURCHASE_REQUISITION_APPROVE"]), isReadOnly: false,
};
const draft = {
  id: "req-a", organizationId: "org-a", requisitionNumber: "REQ-A", title: "Paper", warehouseId: "wh-a",
  requestedByUserId: "requester-a", requiredDate: new Date("2026-12-31T00:00:00Z"), status: "DRAFT", items: [{ id: "item-a", productId: "product-a", quantity: "2", estimatedUnitPrice: "0" }],
};
const input = { title: "Paper", warehouseId: "wh-a", requiredDate: "2026-12-31", items: [{ productId: "product-a", quantity: "2", estimatedUnitPrice: "0" }] };

function prisma(tx: Record<string, unknown>) {
  return { $transaction: (callback: (value: unknown) => unknown) => callback(tx) } as unknown as PrismaClient;
}

describe("purchase requisition workflow", () => {
  it("rounds quotation prices half up to the purchase order's four decimal places", () => {
    expect(purchaseOrderUnitCostFromQuotation("2.34564")).toBe("2.3456");
    expect(purchaseOrderUnitCostFromQuotation("2.34565")).toBe("2.3457");
    expect(purchaseOrderUnitCostFromQuotation("99999999999999.999949")).toBe("99999999999999.9999");
    expect(() => purchaseOrderUnitCostFromQuotation("99999999999999.999950")).toThrowError(
      expect.objectContaining({ code: "PURCHASE_ORDER_UNIT_COST_OVERFLOW" }),
    );
  });

  it("scopes listing and detail reads to the verified organization", async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const count = vi.fn().mockResolvedValue(0);
    const listDb = { purchaseRequisition: { findMany, count } } as unknown as PrismaClient;
    await listPurchaseRequisitions(listDb, actor, { page: 2, pageSize: 10 });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: "org-a" }, skip: 10, take: 10 }));
    const findUnique = vi.fn().mockResolvedValue(null);
    await expect(getPurchaseRequisitionById({ purchaseRequisition: { findUnique } } as unknown as PrismaClient, actor, "req-from-org-b")).rejects.toMatchObject({ status: 404 });
    expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId_id: { organizationId: "org-a", id: "req-from-org-b" } } }));
  });

  it("validates positive item quantities before opening a transaction", async () => {
    const transaction = vi.fn();
    const db = { $transaction: transaction } as unknown as PrismaClient;
    await expect(createPurchaseRequisition(db, actor, { ...input, items: [{ productId: "product-a", quantity: "0", estimatedUnitPrice: "0" }] })).rejects.toMatchObject({ status: 400, code: "INVALID_REQUISITION_AMOUNT" });
    expect(transaction).not.toHaveBeenCalled();
  });

  it("creates an organization-owned draft and history in the same transaction", async () => {
    const create = vi.fn().mockResolvedValue({ ...draft, requisitionNumber: "REQ-generated" });
    const historyCreate = vi.fn().mockResolvedValue({});
    const auditCreate = vi.fn().mockResolvedValue({});
    const tx = {
      warehouse: { findUnique: vi.fn().mockResolvedValue({ id: "wh-a", isActive: true }) },
      product: { findMany: vi.fn().mockResolvedValue([{ id: "product-a" }]) },
      purchaseRequisition: { create },
      purchaseRequisitionHistory: { create: historyCreate },
      auditLog: { create: auditCreate },
    };
    await createPurchaseRequisition(prisma(tx), actor, input);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ organizationId: "org-a", requestedByUserId: "requester-a" }) }));
    expect(historyCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ organizationId: "org-a", fromStatus: null, toStatus: "DRAFT" }) }));
    expect(auditCreate).toHaveBeenCalledTimes(1);
  });

  it("allows only the requester to edit or submit a draft", async () => {
    const update = vi.fn();
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: "req-a" }]),
      purchaseRequisition: { findUnique: vi.fn().mockResolvedValue(draft), update },
    };
    const otherRequester = { ...actor, userId: "requester-b" };
    await expect(updatePurchaseRequisition(prisma(tx), otherRequester, "req-a", { title: "Changed" })).rejects.toMatchObject({ status: 403, code: "REQUESTER_REQUIRED" });
    await expect(submitPurchaseRequisition(prisma(tx), otherRequester, "req-a")).rejects.toMatchObject({ status: 403, code: "REQUESTER_REQUIRED" });
    expect(update).not.toHaveBeenCalled();
  });

  it("locks transitions, rejects self-approval and records approval history", async () => {
    const submitted = { ...draft, status: "SUBMITTED", requestedByUserId: "requester-a" };
    const update = vi.fn().mockResolvedValue({ ...submitted, status: "APPROVED" });
    const historyCreate = vi.fn().mockResolvedValue({});
    const auditCreate = vi.fn().mockResolvedValue({});
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: "req-a" }]),
      purchaseRequisition: { findUnique: vi.fn().mockResolvedValue(submitted), update },
      purchaseRequisitionHistory: { create: historyCreate },
      auditLog: { create: auditCreate },
    };
    await expect(decidePurchaseRequisition(prisma(tx), actor, "req-a", "APPROVE")).rejects.toMatchObject({ status: 403, code: "REQUESTER_CANNOT_APPROVE" });
    expect(update).not.toHaveBeenCalled();
    const approver = { ...actor, userId: "approver-b" };
    await decidePurchaseRequisition(prisma(tx), approver, "req-a", "APPROVE");
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "APPROVED", decidedByUserId: "approver-b" }) }));
    expect(historyCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ fromStatus: "SUBMITTED", toStatus: "APPROVED" }) }));
  });

  it("requires a rejection reason and an approval permission", async () => {
    const transaction = vi.fn();
    const db = { $transaction: transaction } as unknown as PrismaClient;
    await expect(decidePurchaseRequisition(db, { ...actor, userId: "approver", permissions: new Set() }, "req-a", "REJECT", "reason")).rejects.toMatchObject({ status: 403 });
    await expect(decidePurchaseRequisition(db, { ...actor, userId: "approver" }, "req-a", "REJECT", "  ")).rejects.toMatchObject({ status: 400, code: "REJECTION_REASON_REQUIRED" });
    expect(transaction).not.toHaveBeenCalled();
  });

  it("records quotations only for approved requisitions with matching item quantities", async () => {
    const approved = { ...draft, status: "APPROVED" };
    const quotationCreate = vi.fn().mockResolvedValue({ id: "quote-a" });
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: "req-a" }]),
      purchaseRequisition: { findUnique: vi.fn().mockResolvedValue(approved) },
      supplier: { findUnique: vi.fn().mockResolvedValue({ id: "supplier-a", isActive: true }) },
      supplierQuotation: { create: quotationCreate },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
    };
    const quoteInput = { requisitionId: "req-a", supplierId: "supplier-a", quotationNumber: "Q-1", currencyCode: "usd", items: [{ requisitionItemId: "item-a", quantity: "2", unitPrice: "3.250000" }] };
    const procurementActor = { ...actor, userId: "procurement-b", permissions: new Set([...actor.permissions, "SUPPLIER_QUOTATION_WRITE"]) };
    await recordSupplierQuotation(prisma(tx), procurementActor, quoteInput);
    expect(quotationCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ organizationId: "org-a", currencyCode: "USD", requisitionId: "req-a" }) }));
    expect(tx.supplier.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId_id: { organizationId: "org-a", id: "supplier-a" } } }));
    await expect(recordSupplierQuotation(prisma(tx), procurementActor, { ...quoteInput, items: [{ ...quoteInput.items[0], quantity: "1" }] })).rejects.toMatchObject({ status: 400, code: "QUOTATION_ITEMS_MISMATCH" });
  });

  it("converts an approved requisition and its same-tenant quotation into one draft PO", async () => {
    const approved = { ...draft, status: "APPROVED", purchaseOrderId: null, items: [{ ...draft.items[0], productId: "product-a" }] };
    const orderCreate = vi.fn().mockResolvedValue({ id: "po-a" });
    const requisitionUpdate = vi.fn().mockResolvedValue({});
    const historyCreate = vi.fn().mockResolvedValue({});
    const auditCreate = vi.fn().mockResolvedValue({});
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: "req-a" }]),
      purchaseRequisition: { findUnique: vi.fn().mockResolvedValue(approved), update: requisitionUpdate },
      supplierQuotation: { findUnique: vi.fn().mockResolvedValue({ id: "quote-a", requisitionId: "req-a", supplierId: "supplier-a", quotationNumber: "Q-1", currencyCode: "BDT", items: [{ requisitionItemId: "item-a", quantity: "2", unitPrice: "3.250055" }] }), update: vi.fn().mockResolvedValue({}) },
      purchaseOrder: { create: orderCreate },
      purchaseRequisitionHistory: { create: historyCreate },
      auditLog: { create: auditCreate },
    };
    const procurementActor = { ...actor, userId: "procurement-b", permissions: new Set([...actor.permissions, "PURCHASE_ORDER_WRITE"]) };
    await generatePurchaseOrderFromQuotation(prisma(tx), procurementActor, "req-a", "quote-a", "PO-1");
    expect(orderCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ organizationId: "org-a", supplierId: "supplier-a", warehouseId: "wh-a", status: "DRAFT" }) }));
    expect(orderCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ items: { create: expect.arrayContaining([expect.objectContaining({ unitCost: "3.2501" })]) } }) }));
    expect(auditCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ metadata: expect.objectContaining({ quotationCurrencyCode: "BDT", unitCostConversions: [{ productId: "product-a", quotationUnitPrice: "3.250055", unitCost: "3.2501" }] }) }) }));
    expect(tx.supplierQuotation.update).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId_id: { organizationId: "org-a", id: "quote-a" } }, data: { selectedAt: expect.any(Date) } }));
    expect(requisitionUpdate).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "CONVERTED", purchaseOrderId: "po-a" } }));
    expect(historyCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ fromStatus: "APPROVED", toStatus: "CONVERTED" }) }));
  });
});
