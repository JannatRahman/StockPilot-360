import { describe, expect, it } from "vitest";
import {
  allocateLandedCostAcrossLayers,
  computeLayerValuation,
  computeWeightedAverageUnitCost,
  planFifoConsumption,
} from "@/server/modules/finance/costing-math";

describe("Phase 5F-6 FIFO Costing & Landed Cost Math", () => {
  it("consumes oldest FIFO layers first with partial consumption and exact decimals", () => {
    const plan = planFifoConsumption(
      [
        {
          id: "L1",
          receivedAt: new Date("2026-10-01T00:00:00Z"),
          remainingQty: "10.0000",
          originalUnitCost: "12.500000",
          effectiveUnitCost: "12.500000",
          currencyCode: "BDT",
        },
        {
          id: "L2",
          receivedAt: new Date("2026-10-05T00:00:00Z"),
          remainingQty: "15.0000",
          originalUnitCost: "15.000000",
          effectiveUnitCost: "15.250000",
          currencyCode: "BDT",
        },
      ],
      "18.0000",
    );

    expect(plan.isFullySatisfied).toBe(true);
    expect(plan.shortfallQty).toBe("0.0000");
    expect(plan.totalConsumedQty).toBe("18.0000");
    // 10 * 12.50 = 125.00 + 8 * 15.25 = 122.00 => 247.00
    expect(plan.totalCost).toBe("247.0000");
    expect(plan.allocations).toHaveLength(2);
    expect(plan.allocations[0]).toMatchObject({
      layerId: "L1",
      quantityConsumed: "10.0000",
      newRemainingQty: "0.0000",
      isClosed: true,
    });
    expect(plan.allocations[1]).toMatchObject({
      layerId: "L2",
      quantityConsumed: "8.0000",
      newRemainingQty: "7.0000",
      isClosed: false,
    });
  });

  it("detects FIFO shortfall accurately without negative remaining quantity", () => {
    const plan = planFifoConsumption(
      [
        {
          id: "L1",
          receivedAt: new Date("2026-10-01T00:00:00Z"),
          remainingQty: "5.0000",
          originalUnitCost: "10.000000",
          effectiveUnitCost: "10.000000",
          currencyCode: "USD",
        },
      ],
      "8.5000",
    );

    expect(plan.isFullySatisfied).toBe(false);
    expect(plan.totalConsumedQty).toBe("5.0000");
    expect(plan.shortfallQty).toBe("3.5000");
    expect(plan.totalCost).toBe("50.0000");
  });

  it("allocates landed cost by VALUE, QUANTITY, WEIGHT, and VOLUME with exact residual penny", () => {
    const layers = [
      {
        id: "A",
        originalQty: "1.0000",
        remainingQty: "1.0000",
        originalUnitCost: "100.000000",
        effectiveUnitCost: "100.000000",
        productWeightKg: "2.0000",
        productVolumeM3: "0.5000",
      },
      {
        id: "B",
        originalQty: "1.0000",
        remainingQty: "1.0000",
        originalUnitCost: "100.000000",
        effectiveUnitCost: "100.000000",
        productWeightKg: "3.0000",
        productVolumeM3: "1.5000",
      },
      {
        id: "C",
        originalQty: "1.0000",
        remainingQty: "1.0000",
        originalUnitCost: "100.000000",
        effectiveUnitCost: "100.000000",
        productWeightKg: "5.0000",
        productVolumeM3: "2.0000",
      },
    ];

    // QUANTITY split of 10.0000 across 3 equal layers => residual assigned deterministically to A
    const byQty = allocateLandedCostAcrossLayers(layers, "10.0000", "QUANTITY");
    expect(byQty.map((x) => x.allocatedAmount)).toEqual([
      "3.3334",
      "3.3333",
      "3.3333",
    ]);

    // WEIGHT split: 2/10, 3/10, 5/10 of 100.0000 => 20, 30, 50
    const byWeight = allocateLandedCostAcrossLayers(layers, "100.0000", "WEIGHT");
    expect(byWeight.map((x) => x.allocatedAmount)).toEqual([
      "20.0000",
      "30.0000",
      "50.0000",
    ]);

    // VOLUME split: 0.5/4, 1.5/4, 2/4 of 80.0000 => 10, 30, 40
    const byVol = allocateLandedCostAcrossLayers(layers, "80.0000", "VOLUME");
    expect(byVol.map((x) => x.allocatedAmount)).toEqual([
      "10.0000",
      "30.0000",
      "40.0000",
    ]);

    // VALUE split on unequal values
    const byVal = allocateLandedCostAcrossLayers(
      [
        { ...layers[0], originalUnitCost: "25.000000", effectiveUnitCost: "25.000000" },
        { ...layers[1], originalUnitCost: "75.000000", effectiveUnitCost: "75.000000" },
      ],
      "40.0000",
      "VALUE",
    );
    expect(byVal.map((x) => x.allocatedAmount)).toEqual(["10.0000", "30.0000"]);
  });

  it("fails closed when WEIGHT or VOLUME product metadata is missing", () => {
    const missing = [
      {
        id: "X",
        originalQty: "5.0000",
        remainingQty: "5.0000",
        originalUnitCost: "10.000000",
        effectiveUnitCost: "10.000000",
        productWeightKg: null,
        productVolumeM3: null,
      },
    ];
    expect(() =>
      allocateLandedCostAcrossLayers(missing, "50.0000", "WEIGHT"),
    ).toThrow("MISSING_WEIGHT:X");
    expect(() =>
      allocateLandedCostAcrossLayers(missing, "50.0000", "VOLUME"),
    ).toThrow("MISSING_VOLUME:X");
  });

  it("computes layer valuation and weighted average unit cost cleanly", () => {
    expect(computeLayerValuation("12.5000", "10.123456")).toBe("126.5432");
    expect(computeWeightedAverageUnitCost("10.0000", "125.0000")).toBe("12.500000");
    expect(computeWeightedAverageUnitCost("0.0000", "0.0000")).toBe("0.000000");
  });
});
