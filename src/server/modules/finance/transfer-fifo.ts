import { addDecimalStrings, compareDecimalStrings, subtractDecimalStrings } from "./decimal";

export function allocateTransferReceiptToFifoSlices<T extends { id: string; quantityConsumed: { toString(): string } }>(slices: T[], acceptedBefore: string, acceptedNow: string) {
  const target = addDecimalStrings(acceptedBefore, acceptedNow, 4);
  let position = "0.0000";
  let allocatedTotal = "0.0000";
  const allocations: Array<{ slice: T; quantity: string }> = [];
  for (const slice of slices) {
    const end = addDecimalStrings(position, slice.quantityConsumed.toString(), 4);
    const startAt = compareDecimalStrings(acceptedBefore, position, 4) > 0 ? (compareDecimalStrings(acceptedBefore, end, 4) < 0 ? acceptedBefore : end) : position;
    const endAt = compareDecimalStrings(target, position, 4) > 0 ? (compareDecimalStrings(target, end, 4) < 0 ? target : end) : position;
    const quantity = compareDecimalStrings(endAt, startAt, 4) > 0 ? subtractDecimalStrings(endAt, startAt, 4) : "0.0000";
    if (compareDecimalStrings(quantity, "0", 4) > 0) { allocations.push({ slice, quantity }); allocatedTotal = addDecimalStrings(allocatedTotal, quantity, 4); }
    position = end;
  }
  if (compareDecimalStrings(allocatedTotal, acceptedNow, 4) !== 0) throw new RangeError("Persisted FIFO transfer slices do not cover accepted receipt quantity.");
  return allocations;
}
