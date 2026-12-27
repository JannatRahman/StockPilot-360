import { describe, expect, it } from "vitest";
import {
  allocateLandedCostAcrossLayers,
  computeLayerValuation,
  computeWeightedAverageUnitCost,
  planFifoConsumption,
} from "@/server/modules/finance/costing-math";

describe("Inventory & FIFO Costing Business Logic", () => {
  it("handles exact single-layer depletion and marks layer closed", () => {
    const plan = planFifoConsumption(
      [
        {
          id: "layer-1",
          receivedAt: new Date("2026-12-01T00:00:00Z"),
          remainingQty: "12.5000",
          originalUnitCost: "40.000000",
          effectiveUnitCost: "44.000000",
          currencyCode: "BDT",
        },
      ],
      "12.5000",
    );
    expect(plan.isFullySatisfied).toBe(true);
    expect(plan.totalCost).toBe("550.0000");
    expect(plan.allocations[0].isClosed).toBe(true);
    expect(plan.allocations[0].newRemainingQty).toBe("0.0000");
  });

  it("allocates landed cost across partially consumed layers using original batch unit cost increment", () => {
    const result = allocateLandedCostAcrossLayers(
      [
        {
          id: "L-A",
          originalQty: "10.0000",
          remainingQty: "6.0000",
          originalUnitCost: "100.000000",
          effectiveUnitCost: "100.000000",
          productWeightKg: "1.0000",
          productVolumeM3: "1.0000",
        },
      ],
      "100.0000",
      "QUANTITY",
    );
    expect(result[0].unitCostIncrement).toBe("10.000000");
    expect(result[0].newEffectiveUnitCost).toBe("110.000000");
    // Only 6 units remain on hand => inventory value delta is 6 * 10 = 60.0000
    expect(result[0].inventoryValueDelta).toBe("60.0000");
  });

  it("rejects zero or negative requested quantities and calculates valuation accurately", () => {
    expect(() => planFifoConsumption([], "0")).toThrow(RangeError);
    expect(() => planFifoConsumption([], "-5")).toThrow(RangeError);
    expect(computeLayerValuation("7.5000", "20.000000")).toBe("150.0000");
    expect(computeWeightedAverageUnitCost("10.0000", "150.0000")).toBe("15.000000");
  });
});
