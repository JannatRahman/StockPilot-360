import { describe, expect, it } from "vitest";
import { normalizeSalesOrderLines } from "@/server/modules/sales/persistent.service";

describe("persistent sales order line validation", () => {
  it("normalizes positive multi-line quantities and prices", () => {
    expect(normalizeSalesOrderLines([
      { productId: "p1", quantity: "2.5", unitPrice: "10.25" },
      { productId: "p2", quantity: 3, unitPrice: 0 },
    ])).toEqual([
      { productId: "p1", quantity: "2.5000", unitPrice: "10.250000" },
      { productId: "p2", quantity: "3.0000", unitPrice: "0.000000" },
    ]);
  });

  it("rejects empty, non-positive and duplicate product lines", () => {
    expect(() => normalizeSalesOrderLines([])).toThrow("At least one order line");
    expect(() => normalizeSalesOrderLines([{ productId: "p1", quantity: "0", unitPrice: "2" }])).toThrow("positive");
    expect(() => normalizeSalesOrderLines([{ productId: "p1", quantity: "1", unitPrice: "-2" }])).toThrow("negative");
    expect(() => normalizeSalesOrderLines([
      { productId: "p1", quantity: "1", unitPrice: "2" },
      { productId: "p1", quantity: "1", unitPrice: "2" },
    ])).toThrow("only once");
  });
});
