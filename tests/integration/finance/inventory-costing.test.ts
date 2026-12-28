import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";
import {
  allocateLandedCostDocument,
  createAndPostStockAdjustment,
  createLandedCostDocument,
  createOpeningInventoryCostLayer,
  createStockTransfer,
  dispatchFulfillmentWithFifoCogs,
  listInventoryCostEvents,
  listInventoryCostLayers,
  postGrnToCostLayers,
  reverseStockAdjustment,
} from "@/server/modules/finance/inventory-costing.service";
import { createSupplier } from "@/server/modules/finance/supplier.service";
import { seedCurrencies } from "../../../prisma/seeds/currencies.seed";
import {
  FINANCE_PERMISSION_KEYS,
  PURCHASE_ORDER_PERMISSION_KEYS,
  seedPermissions,
} from "../../../prisma/seeds/permissions.seed";
import { transitionPurchaseOrder } from "@/server/modules/approvals/purchase-order.service";

function loadTestDbUrl(): string {
  const candidates: string[] = [];
  if (process.env.TEST_DATABASE_URL?.trim()) {
    candidates.push(process.env.TEST_DATABASE_URL.trim());
  }
  for (const envPath of [".env", "D:/StockPilot-360/.env"]) {
    if (!fs.existsSync(envPath)) continue;
    const raw = fs.readFileSync(envPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*TEST_DATABASE_URL\s*=\s*(.*)\s*$/);
      if (m) candidates.push(m[1].trim());
    }
  }
  for (const candidate of candidates) {
    let val = candidate;
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    const parsed = new URL(val);
    if (parsed.pathname !== "/stockpilot_360_test") {
      throw new Error(`SAFETY ABORT: Expected stockpilot_360_test, got ${parsed.pathname}`);
    }
    return val;
  }
  throw new Error("TEST_DATABASE_URL not configured");
}

function makeActor(
  overrides: Partial<VerifiedFinanceActor> & {
    userId: string;
    organizationId: string;
  },
): VerifiedFinanceActor {
  return {
    email: `${overrides.userId}@example.com`,
    name: overrides.userId,
    membershipId: `mem-${overrides.userId}`,
    roleKeys: ["OWNER"],
    permissions: new Set(FINANCE_PERMISSION_KEYS),
    isReadOnly: false,
    ...overrides,
  };
}

describe("Phase 5F-6 FIFO Costing & COGS Backend (real PostgreSQL on stockpilot_360_test)", () => {
  let prisma: PrismaClient;
  const runId = `f6-${Date.now()}`;
  const orgA = `org-a-${runId}`;
  const orgB = `org-b-${runId}`;

  let ownerA: VerifiedFinanceActor;
  let auditorA: VerifiedFinanceActor;
  let ownerB: VerifiedFinanceActor;

  let wh1Id: string;
  let wh2Id: string;
  let prodAId: string;
  let prodBId: string;
  let prodRaceId: string;
  let supplierId: string;

  beforeAll(async () => {
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: loadTestDbUrl() }),
    });
    await seedCurrencies(prisma);
    await seedPermissions(prisma);

    await prisma.organization.createMany({
      data: [
        {
          id: orgA,
          name: "Org A 5F6",
          slug: `org-a-${runId}`,
          baseCurrencyCode: "BDT",
          timezone: "Asia/Dhaka",
        },
        {
          id: orgB,
          name: "Org B 5F6",
          slug: `org-b-${runId}`,
          baseCurrencyCode: "BDT",
          timezone: "Asia/Dhaka",
        },
      ],
    });

    ownerA = makeActor({ userId: `owner-a-${runId}`, organizationId: orgA });
    auditorA = makeActor({
      userId: `aud-a-${runId}`,
      organizationId: orgA,
      roleKeys: ["AUDITOR"],
      permissions: new Set(["INVENTORY_COST_READ", "FINANCE_REPORT_READ"]),
      isReadOnly: true,
    });
    ownerB = makeActor({ userId: `owner-b-${runId}`, organizationId: orgB });

    await prisma.accountingPeriod.createMany({
      data: [
        {
          organizationId: orgA,
          code: "2026-11",
          startDate: new Date("2026-11-01"),
          endDate: new Date("2026-11-30"),
          status: "CLOSED",
        },
        {
          organizationId: orgA,
          code: "2026-12",
          startDate: new Date("2026-12-01"),
          endDate: new Date("2026-12-31"),
          status: "OPEN",
        },
      ],
    });

    wh1Id = (
      await prisma.warehouse.create({
        data: { organizationId: orgA, code: `WH1-${runId}`, name: "Main Warehouse" },
      })
    ).id;
    wh2Id = (
      await prisma.warehouse.create({
        data: { organizationId: orgA, code: `WH2-${runId}`, name: "Secondary Warehouse" },
      })
    ).id;

    prodAId = (
      await prisma.product.create({
        data: {
          organizationId: orgA,
          sku: `SKU-A-${runId}`,
          name: "Steel Coil",
          weightKg: "10.0000",
          volumeM3: "2.0000",
        },
      })
    ).id;
    prodBId = (
      await prisma.product.create({
        data: {
          organizationId: orgA,
          sku: `SKU-B-${runId}`,
          name: "Copper Wire",
          weightKg: "5.0000",
          volumeM3: "0.5000",
        },
      })
    ).id;
    prodRaceId = (
      await prisma.product.create({
        data: {
          organizationId: orgA,
          sku: `SKU-RACE-${runId}`,
          name: "Limited Chip",
        },
      })
    ).id;

    supplierId = (
      await createSupplier(prisma, ownerA, {
        code: `SUP-${runId}`,
        name: "Costing Supplier",
        defaultCurrency: "BDT",
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function createPurchaseOrderFixture(
    suffix: string,
    orderedQty: string,
    receivedQty = "0.0000",
    status: "DRAFT" | "APPROVED" = "APPROVED",
  ) {
    return prisma.purchaseOrder.create({
      data: {
        organizationId: orgA,
        poNumber: `PO-GRN-${suffix}-${runId}`,
        supplierId,
        warehouseId: wh1Id,
        currencyCode: "BDT",
        orderDate: new Date("2026-12-01"),
        status,
        createdByUserId: ownerA.userId,
        items: {
          create: {
            productId: prodAId,
            orderedQty,
            receivedQty,
            unitPrice: "120.000000",
          },
        },
      },
      include: { items: true },
    });
  }

  async function createDraftReceipt(
    suffix: string,
    purchaseOrderId: string,
    poItemId: string,
    receivedQty: string,
  ) {
    return prisma.goodsReceivedNote.create({
      data: {
        organizationId: orgA,
        grnNumber: `GRN-GUARD-${suffix}-${runId}`,
        supplierId,
        warehouseId: wh1Id,
        purchaseOrderId,
        receivedDate: new Date("2026-12-12"),
        receivedByUserId: ownerA.userId,
        items: {
          create: {
            productId: prodAId,
            poItemId,
            receivedQty,
            estimatedUnitCost: "120.000000",
            currencyCode: "BDT",
          },
        },
      },
      include: { items: true },
    });
  }

  it("handles opening layer, GRN posting, landed cost allocation, duplicate guard, and closed period", async () => {
    // Closed period blocked
    await expect(
      createOpeningInventoryCostLayer(prisma, ownerA, {
        warehouseId: wh1Id,
        productId: prodAId,
        quantity: "10",
        unitCost: "100",
        currencyCode: "BDT",
        businessDate: "2026-11-15",
      }),
    ).rejects.toMatchObject({ status: 422, code: "ACCOUNTING_PERIOD_CLOSED" });

    // Read-only auditor forbidden on mutations
    await expect(
      createOpeningInventoryCostLayer(prisma, auditorA, {
        warehouseId: wh1Id,
        productId: prodAId,
        quantity: "10",
        unitCost: "100",
        currencyCode: "BDT",
        businessDate: "2026-12-01",
      }),
    ).rejects.toMatchObject({ status: 403, code: "READ_ONLY_ROLE_FORBIDDEN" });

    // Opening inventory layer: 10 units @ 100 BDT = 1,000 BDT
    const openRes = await createOpeningInventoryCostLayer(prisma, ownerA, {
      warehouseId: wh1Id,
      productId: prodAId,
      quantity: "10",
      unitCost: "100",
      currencyCode: "BDT",
      businessDate: "2026-12-01",
      idempotencyKey: `open-${runId}`,
    });
    expect(openRes.idempotentReplay).toBe(false);

    // Idempotent replay does NOT duplicate layer or balance
    const openReplay = await createOpeningInventoryCostLayer(prisma, ownerA, {
      warehouseId: wh1Id,
      productId: prodAId,
      quantity: "10",
      unitCost: "100",
      currencyCode: "BDT",
      businessDate: "2026-12-01",
      idempotencyKey: `open-${runId}`,
    });
    expect(openReplay.idempotentReplay).toBe(true);

    // GRN receipt: 20 units @ 120 BDT = 2,400 BDT + 10 units prodB @ 200 BDT
    const grn = await prisma.goodsReceivedNote.create({
      data: {
        organizationId: orgA,
        grnNumber: `GRN-${runId}`,
        supplierId,
        warehouseId: wh1Id,
        receivedDate: new Date("2026-12-03"),
        receivedAt: new Date("2026-12-03T10:00:00Z"),
        receivedByUserId: ownerA.userId,
        items: {
          create: [
            {
              productId: prodAId,
              receivedQty: "20.0000",
              estimatedUnitCost: "120.000000",
              currencyCode: "BDT",
            },
            {
              productId: prodBId,
              receivedQty: "10.0000",
              estimatedUnitCost: "200.000000",
              currencyCode: "BDT",
            },
          ],
        },
      },
      include: { items: true },
    });

    const grnPost = await postGrnToCostLayers(prisma, ownerA, grn.id);
    expect(grnPost.alreadyPosted).toBe(false);
    expect(grnPost.layers).toHaveLength(2);

    // Replay GRN post is idempotent
    const grnPost2 = await postGrnToCostLayers(prisma, ownerA, grn.id);
    expect(grnPost2.alreadyPosted).toBe(true);

    // Landed cost freight of 440 BDT allocated by VALUE across the 2 GRN layers
    // GRN Layer A value = 20 * 120 = 2400; GRN Layer B value = 10 * 200 = 2000; total = 4400
    // => A gets 240 (+12/unit => effective 132), B gets 200 (+20/unit => effective 220)
    const lcDoc = await createLandedCostDocument(prisma, ownerA, {
      documentNumber: `LC-${runId}`,
      costType: "FREIGHT",
      allocationMethod: "VALUE",
      currencyCode: "BDT",
      totalAmount: "440.0000",
      documentDate: "2026-12-04",
    });

    const alloc = await allocateLandedCostDocument(prisma, ownerA, lcDoc.document.id, {
      targetLayerIds: grnPost.layers.map((l) => l.id),
      allocationMethod: "VALUE",
      businessDate: "2026-12-04",
    });
    expect(alloc.allocations).toHaveLength(2);

    // Duplicate allocation blocked
    await expect(
      allocateLandedCostDocument(prisma, ownerA, lcDoc.document.id, {
        targetLayerIds: grnPost.layers.map((l) => l.id),
      }),
    ).rejects.toMatchObject({ status: 409, code: "LANDED_COST_ALREADY_ALLOCATED" });

    const layerA = await prisma.inventoryCostLayer.findUnique({
      where: { organizationId_id: { organizationId: orgA, id: grnPost.layers.find((l) => l.productId === prodAId)!.id } },
    });
    expect(layerA!.effectiveUnitCost.toString()).toBe("132");

    // Tenant isolation: ownerB sees 0 layers & 0 events
    const orgBLayers = await listInventoryCostLayers(prisma, ownerB);
    const orgBEvents = await listInventoryCostEvents(prisma, ownerB);
    expect(orgBLayers.total).toBe(0);
    expect(orgBEvents.total).toBe(0);
  });

  it("transfers multi-layer FIFO stock preserving original unit costs & receivedAt timestamps", async () => {
    // WH1 currently holds prodA:
    //   - Opening layer: 10 @ 100 (2026-12-01)
    //   - GRN layer:     20 @ 132 (2026-12-03)
    // Transfer 15 units WH1 -> WH2 => consumes 10@100 + 5@132 = 1660, creates TWO layers in WH2!
    const trf = await createStockTransfer(prisma, ownerA, {
      transferNumber: `TRF-${runId}`,
      sourceWarehouseId: wh1Id,
      destWarehouseId: wh2Id,
      transferDate: "2026-12-05",
      executeImmediately: true,
      items: [{ productId: prodAId, quantity: "15.0000" }],
    });

    expect(trf.transfer.status).toBe("RECEIVED");
    expect(trf.createdDestLayers).toHaveLength(2);

    const wh2Layers = await listInventoryCostLayers(prisma, auditorA, {
      warehouseId: wh2Id,
      productId: prodAId,
    });
    expect(wh2Layers.items).toHaveLength(2);
    expect(wh2Layers.items[0].originalQty).toBe("10.0000");
    expect(wh2Layers.items[0].effectiveUnitCost).toBe("100.000000");
    expect(wh2Layers.items[0].receivedAt.slice(0, 10)).toBe("2026-12-01");
    expect(wh2Layers.items[1].originalQty).toBe("5.0000");
    expect(wh2Layers.items[1].effectiveUnitCost).toBe("132.000000");
    expect(wh2Layers.items[1].receivedAt.slice(0, 10)).toBe("2026-12-03");

    const bal1 = await prisma.inventoryBalance.findUnique({
      where: { organizationId_productId_warehouseId: { organizationId: orgA, productId: prodAId, warehouseId: wh1Id } },
    });
    const bal2 = await prisma.inventoryBalance.findUnique({
      where: { organizationId_productId_warehouseId: { organizationId: orgA, productId: prodAId, warehouseId: wh2Id } },
    });
    expect(bal1!.quantity.toString()).toBe("15");
    expect(bal2!.quantity.toString()).toBe("15");
  });

  it("handles sales fulfillment COGS, rollback on insufficient stock, and immutable adjustment reversals", async () => {
    // Sales Order for prodA from WH2 (12 units => 10@100 + 2@132 = 1264 COGS!)
    const so = await prisma.salesOrder.create({
      data: {
        organizationId: orgA,
        orderNumber: `SO-${runId}`,
        customerName: "Acme Buyer",
        warehouseId: wh2Id,
        currencyCode: "BDT",
        orderDate: new Date("2026-12-06"),
        createdByUserId: ownerA.userId,
        items: {
          create: [
            {
              productId: prodAId,
              orderedQty: "20.0000",
              unitPrice: "200.000000",
            },
          ],
        },
      },
      include: { items: true },
    });

    const fulfill = await dispatchFulfillmentWithFifoCogs(prisma, ownerA, {
      salesOrderId: so.id,
      fulfillmentNo: `FUL-${runId}`,
      dispatchDate: "2026-12-06",
      items: [{ salesOrderItemId: so.items[0].id, quantity: "12.0000" }],
    });
    expect(fulfill.totalCogsBase).toBe("1264.0000");

    // Attempt over-dispatch exceeding remaining 3 units in WH2 => MUST roll back atomically!
    await expect(
      dispatchFulfillmentWithFifoCogs(prisma, ownerA, {
        salesOrderId: so.id,
        fulfillmentNo: `FUL-FAIL-${runId}`,
        dispatchDate: "2026-12-06",
        items: [{ salesOrderItemId: so.items[0].id, quantity: "8.0000" }],
      }),
    ).rejects.toMatchObject({ status: 422, code: "INSUFFICIENT_STOCK" });

    // Confirm zero orphaned fulfillment or movement committed
    const orphanFul = await prisma.fulfillment.findUnique({
      where: { organizationId_fulfillmentNo: { organizationId: orgA, fulfillmentNo: `FUL-FAIL-${runId}` } },
    });
    expect(orphanFul).toBeNull();

    // Positive adjustment (+4 @ 150) then immutable compensating reversal
    const adjInc = await createAndPostStockAdjustment(prisma, ownerA, {
      adjustmentNumber: `ADJ-INC-${runId}`,
      warehouseId: wh2Id,
      productId: prodAId,
      type: "INCREASE",
      quantityDelta: "4.0000",
      unitCost: "150.000000",
      currencyCode: "BDT",
      reason: "Cycle count surplus",
      adjustmentDate: "2026-12-07",
    });
    expect(adjInc.totalCostDelta).toBe("600.0000");

    const revInc = await reverseStockAdjustment(prisma, ownerA, adjInc.adjustment.id, {
      reversalDate: "2026-12-08",
      reason: "Recount corrected",
    });
    expect(revInc.reversalAdjustment.adjustmentNumber).toBe(`REV-ADJ-INC-${runId}`);

    // Duplicate reversal rejected
    await expect(
      reverseStockAdjustment(prisma, ownerA, adjInc.adjustment.id, {
        reversalDate: "2026-12-08",
        reason: "Duplicate attempt",
      }),
    ).rejects.toMatchObject({ status: 409, code: "ADJUSTMENT_ALREADY_REVERSED" });

    // Negative adjustment (-2 from WH2 remaining 3@132) then compensating reversal restores layer!
    const adjDec = await createAndPostStockAdjustment(prisma, ownerA, {
      adjustmentNumber: `ADJ-DEC-${runId}`,
      warehouseId: wh2Id,
      productId: prodAId,
      type: "DECREASE",
      quantityDelta: "-2.0000",
      reason: "Damaged goods",
      adjustmentDate: "2026-12-09",
    });
    expect(adjDec.totalCostDelta).toBe("-264.0000");

    await reverseStockAdjustment(prisma, ownerA, adjDec.adjustment.id, {
      reversalDate: "2026-12-10",
      reason: "Items recovered",
    });

    const finalBal = await prisma.inventoryBalance.findUnique({
      where: { organizationId_productId_warehouseId: { organizationId: orgA, productId: prodAId, warehouseId: wh2Id } },
    });
    expect(finalBal!.quantity.toString()).toBe("3"); // 15 - 12 + 4 - 4 - 2 + 2 = 3
  });

  it("persists PO submission, approval, rejection, send, cancellation, and serialized decisions", async () => {
    const poWriter = makeActor({
      userId: `po-writer-${runId}`,
      organizationId: orgA,
      permissions: new Set([...FINANCE_PERMISSION_KEYS, "PURCHASE_ORDER_WRITE"]),
    });
    const poApprover = makeActor({
      userId: `po-approver-${runId}`,
      organizationId: orgA,
      permissions: new Set([...FINANCE_PERMISSION_KEYS, ...PURCHASE_ORDER_PERMISSION_KEYS]),
    });
    const draft = await createPurchaseOrderFixture("WORKFLOW", "10.0000", "0.0000", "DRAFT");

    await expect(
      transitionPurchaseOrder(prisma, poApprover, draft.id, { action: "APPROVE" }),
    ).rejects.toMatchObject({ status: 409, code: "INVALID_PURCHASE_ORDER_TRANSITION" });
    await transitionPurchaseOrder(prisma, poWriter, draft.id, { action: "SUBMIT_FOR_APPROVAL" });
    await expect(
      transitionPurchaseOrder(prisma, poWriter, draft.id, { action: "APPROVE" }),
    ).rejects.toMatchObject({ status: 403, code: "PERMISSION_DENIED" });
    await transitionPurchaseOrder(prisma, poApprover, draft.id, {
      action: "REJECT",
      reason: "Please correct the delivery date.",
    });

    const rejection = await prisma.auditLog.findFirstOrThrow({
      where: {
        organizationId: orgA,
        resourceType: "PurchaseOrder",
        resourceId: draft.id,
        action: "REJECT_PURCHASE_ORDER",
      },
    });
    expect(rejection.reason).toBe("Please correct the delivery date.");
    expect(rejection.actorUserId).toBe(poApprover.userId);
    expect(rejection.createdAt).toBeInstanceOf(Date);

    const writerInOtherOrg = makeActor({
      userId: `other-po-writer-${runId}`,
      organizationId: orgB,
      permissions: new Set([...FINANCE_PERMISSION_KEYS, "PURCHASE_ORDER_WRITE"]),
    });
    await expect(
      transitionPurchaseOrder(prisma, writerInOtherOrg, draft.id, { action: "SUBMIT_FOR_APPROVAL" }),
    ).rejects.toMatchObject({ status: 404, code: "PURCHASE_ORDER_NOT_FOUND" });

    await transitionPurchaseOrder(prisma, poWriter, draft.id, { action: "SUBMIT_FOR_APPROVAL" });
    await transitionPurchaseOrder(prisma, poApprover, draft.id, { action: "APPROVE" });
    const sent = await transitionPurchaseOrder(prisma, poWriter, draft.id, { action: "SEND_TO_SUPPLIER" });
    expect(sent.purchaseOrder.status).toBe("SENT_TO_SUPPLIER");
    await expect(
      transitionPurchaseOrder(prisma, poWriter, draft.id, { action: "CANCEL" }),
    ).rejects.toMatchObject({ status: 409, code: "INVALID_PURCHASE_ORDER_TRANSITION" });

    const cancelledDraft = await createPurchaseOrderFixture("CANCEL", "3.0000", "0.0000", "DRAFT");
    const cancelled = await transitionPurchaseOrder(prisma, poWriter, cancelledDraft.id, {
      action: "CANCEL",
      reason: "Duplicate request",
    });
    expect(cancelled.purchaseOrder.status).toBe("CANCELLED");
    await expect(
      transitionPurchaseOrder(prisma, poWriter, cancelledDraft.id, { action: "SUBMIT_FOR_APPROVAL" }),
    ).rejects.toMatchObject({ status: 409, code: "INVALID_PURCHASE_ORDER_TRANSITION" });

    const concurrentDraft = await createPurchaseOrderFixture("DECISION-RACE", "5.0000", "0.0000", "DRAFT");
    await transitionPurchaseOrder(prisma, poWriter, concurrentDraft.id, { action: "SUBMIT_FOR_APPROVAL" });
    const decisions = await Promise.allSettled([
      transitionPurchaseOrder(prisma, poApprover, concurrentDraft.id, { action: "APPROVE" }),
      transitionPurchaseOrder(prisma, poApprover, concurrentDraft.id, {
        action: "REJECT",
        reason: "Concurrent rejection attempt",
      }),
    ]);
    expect(decisions.filter((decision) => decision.status === "fulfilled")).toHaveLength(1);
    const failedDecision = decisions.find((decision) => decision.status === "rejected");
    expect(failedDecision).toMatchObject({
      reason: { status: 409, code: "INVALID_PURCHASE_ORDER_TRANSITION" },
    });
    const decisionAudits = await prisma.auditLog.findMany({
      where: {
        organizationId: orgA,
        resourceType: "PurchaseOrder",
        resourceId: concurrentDraft.id,
        action: { in: ["APPROVE_PURCHASE_ORDER", "REJECT_PURCHASE_ORDER"] },
      },
    });
    expect(decisionAudits).toHaveLength(1);
  });

  it("serializes concurrent FIFO stock consumptions without negative inventory or double-spend", async () => {
    await createOpeningInventoryCostLayer(prisma, ownerA, {
      warehouseId: wh1Id,
      productId: prodRaceId,
      quantity: "10.0000",
      unitCost: "50.000000",
      currencyCode: "BDT",
      businessDate: "2026-12-01",
    });

    // Two concurrent requests each try to take 7 units from a pool of 10 -> EXACTLY ONE succeeds!
    const results = await Promise.allSettled([
      createAndPostStockAdjustment(prisma, ownerA, {
        adjustmentNumber: `RACE-1-${runId}`,
        warehouseId: wh1Id,
        productId: prodRaceId,
        type: "DECREASE",
        quantityDelta: "-7.0000",
        reason: "Concurrent draw 1",
        adjustmentDate: "2026-12-11",
      }),
      createAndPostStockAdjustment(prisma, ownerA, {
        adjustmentNumber: `RACE-2-${runId}`,
        warehouseId: wh1Id,
        productId: prodRaceId,
        type: "DECREASE",
        quantityDelta: "-7.0000",
        reason: "Concurrent draw 2",
        adjustmentDate: "2026-12-11",
      }),
    ]);

    const succeeded = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected");
    expect(succeeded).toHaveLength(1);
    expect(failed).toHaveLength(1);

    const bal = await prisma.inventoryBalance.findUnique({
      where: {
        organizationId_productId_warehouseId: {
          organizationId: orgA,
          productId: prodRaceId,
          warehouseId: wh1Id,
        },
      },
    });
    expect(bal!.quantity.toString()).toBe("3");
  });

  it("rejects invalid PO item links and excess quantities, and serializes concurrent GRN receipts", async () => {
    const linkedPo = await createPurchaseOrderFixture("LINKED", "10.0000");
    const otherPo = await createPurchaseOrderFixture("OTHER", "10.0000");
    const wrongLinkGrn = await createDraftReceipt(
      "WRONG-ITEM",
      linkedPo.id,
      otherPo.items[0].id,
      "2.0000",
    );

    await expect(postGrnToCostLayers(prisma, ownerA, wrongLinkGrn.id)).rejects.toMatchObject({
      status: 422,
      code: "PO_ITEM_LINK_MISMATCH",
    });
    expect(
      (await prisma.goodsReceivedNote.findUniqueOrThrow({
        where: { organizationId_id: { organizationId: orgA, id: wrongLinkGrn.id } },
      })).status,
    ).toBe("DRAFT");
    expect(
      (await prisma.purchaseOrderItem.findUniqueOrThrow({
        where: { organizationId_id: { organizationId: orgA, id: linkedPo.items[0].id } },
      })).receivedQty.toString(),
    ).toBe("0");

    const nearlyReceivedPo = await createPurchaseOrderFixture("EXCESS", "10.0000", "8.0000");
    const excessiveGrn = await createDraftReceipt(
      "EXCESS",
      nearlyReceivedPo.id,
      nearlyReceivedPo.items[0].id,
      "3.0000",
    );
    await expect(postGrnToCostLayers(prisma, ownerA, excessiveGrn.id)).rejects.toMatchObject({
      status: 422,
      code: "PO_RECEIPT_EXCEEDS_OUTSTANDING",
    });
    expect(
      (await prisma.purchaseOrderItem.findUniqueOrThrow({
        where: { organizationId_id: { organizationId: orgA, id: nearlyReceivedPo.items[0].id } },
      })).receivedQty.toString(),
    ).toBe("8");

    const concurrentPo = await createPurchaseOrderFixture("RACE", "10.0000");
    const concurrentGrnA = await createDraftReceipt(
      "RACE-A",
      concurrentPo.id,
      concurrentPo.items[0].id,
      "6.0000",
    );
    const concurrentGrnB = await createDraftReceipt(
      "RACE-B",
      concurrentPo.id,
      concurrentPo.items[0].id,
      "6.0000",
    );
    const results = await Promise.allSettled([
      postGrnToCostLayers(prisma, ownerA, concurrentGrnA.id),
      postGrnToCostLayers(prisma, ownerA, concurrentGrnB.id),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((result) => result.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toMatchObject({
      reason: { status: 422, code: "PO_RECEIPT_EXCEEDS_OUTSTANDING" },
    });
    expect(
      (await prisma.purchaseOrderItem.findUniqueOrThrow({
        where: { organizationId_id: { organizationId: orgA, id: concurrentPo.items[0].id } },
      })).receivedQty.toString(),
    ).toBe("6");
    const concurrentStatuses = await prisma.goodsReceivedNote.findMany({
      where: { organizationId: orgA, id: { in: [concurrentGrnA.id, concurrentGrnB.id] } },
      select: { status: true },
    });
    expect(concurrentStatuses.filter((grn) => grn.status === "POSTED")).toHaveLength(1);
    expect(concurrentStatuses.filter((grn) => grn.status === "DRAFT")).toHaveLength(1);
  });
});
