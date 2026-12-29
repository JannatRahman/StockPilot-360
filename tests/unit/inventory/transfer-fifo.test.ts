import { describe, expect, it } from "vitest";
import { allocateTransferReceiptToFifoSlices } from "@/server/modules/finance/transfer-fifo";

describe("staged transfer FIFO receipt allocation", () => {
  const slices = [
    { id: "fifo-a", quantityConsumed: "2.0000", unitCost: "10.000000" },
    { id: "fifo-b", quantityConsumed: "3.0000", unitCost: "12.000000" },
  ];
  it("allocates accepted partial receipts across original slices once in FIFO order", () => {
    expect(allocateTransferReceiptToFifoSlices(slices, "0", "1.5").map((entry) => [entry.slice.id, entry.quantity])).toEqual([["fifo-a", "1.5000"]]);
    expect(allocateTransferReceiptToFifoSlices(slices, "1.5", "2").map((entry) => [entry.slice.id, entry.quantity])).toEqual([["fifo-a", "0.5000"], ["fifo-b", "1.5000"]]);
  });
  it("rejects allocations beyond persisted FIFO transfer slices", () => {
    expect(() => allocateTransferReceiptToFifoSlices(slices, "4", "2")).toThrow("do not cover");
  });
});
