import { describe, expect, it } from "vitest";
import { calculateStockCountVariance } from "@/server/modules/inventory/stock-count.math";

describe("stock count variance", () => {
  it("calculates positive, negative, and exact decimal variances", () => {
    expect(calculateStockCountVariance("12.5000", "10.0000")).toBe("2.5000");
    expect(calculateStockCountVariance("8.2500", "10.0000")).toBe("-1.7500");
    expect(calculateStockCountVariance("10.0000", "10.0000")).toBe("0.0000");
  });
});
