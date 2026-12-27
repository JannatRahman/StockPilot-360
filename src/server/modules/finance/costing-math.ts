import {
  addDecimalStrings,
  compareDecimalStrings,
  divideDecimalStringsHalfUp,
  formatScaledDecimal,
  multiplyDecimalStringsHalfUp,
  parseScaledDecimal,
  subtractDecimalStrings,
} from "./decimal";

export type LandedCostAllocationMethodInput =
  | "QUANTITY"
  | "VALUE"
  | "WEIGHT"
  | "VOLUME";

export interface FifoLayerCandidate {
  id: string;
  receivedAt: Date;
  remainingQty: string; // scale 4
  originalUnitCost: string; // scale 6
  effectiveUnitCost: string; // scale 6
  currencyCode: string;
}

export interface FifoLayerConsumptionPlan {
  layerId: string;
  receivedAt: Date;
  currencyCode: string;
  originalUnitCost: string;
  unitCost: string; // effectiveUnitCost at consumption time (scale 6)
  quantityConsumed: string; // scale 4
  totalCost: string; // scale 4
  newRemainingQty: string; // scale 4
  isClosed: boolean;
}

export interface FifoConsumptionPlanResult {
  allocations: FifoLayerConsumptionPlan[];
  totalConsumedQty: string; // scale 4
  totalCost: string; // scale 4
  shortfallQty: string; // scale 4
  isFullySatisfied: boolean;
}

/**
 * Computes exact deterministic FIFO consumption plan across pre-sorted layers
 * (`receivedAt ASC, id ASC`). Uses pure BigInt fixed-point decimal math.
 */
export function planFifoConsumption(
  sortedLayers: readonly FifoLayerCandidate[],
  requestedQty: string,
): FifoConsumptionPlanResult {
  const zeroQty = BigInt(0);
  let remainingToConsume = parseScaledDecimal(requestedQty, 4);

  if (remainingToConsume <= zeroQty) {
    throw new RangeError("Requested FIFO consumption quantity must be > 0.");
  }

  const allocations: FifoLayerConsumptionPlan[] = [];
  let totalConsumed = zeroQty;
  let totalCost = "0.0000";

  for (const layer of sortedLayers) {
    if (remainingToConsume <= zeroQty) break;
    const avail = parseScaledDecimal(layer.remainingQty, 4);
    if (avail <= zeroQty) continue;

    const take = avail < remainingToConsume ? avail : remainingToConsume;
    const takeStr = formatScaledDecimal(take, 4);
    const newRem = avail - take;
    const newRemStr = formatScaledDecimal(newRem, 4);
    const unitCostStr = addDecimalStrings("0", layer.effectiveUnitCost, 6);
    const lineCost = multiplyDecimalStringsHalfUp(takeStr, unitCostStr, 4, 6, 4);

    allocations.push({
      layerId: layer.id,
      receivedAt: layer.receivedAt,
      currencyCode: layer.currencyCode,
      originalUnitCost: addDecimalStrings("0", layer.originalUnitCost, 6),
      unitCost: unitCostStr,
      quantityConsumed: takeStr,
      totalCost: lineCost,
      newRemainingQty: newRemStr,
      isClosed: newRem === zeroQty,
    });

    remainingToConsume -= take;
    totalConsumed += take;
    totalCost = addDecimalStrings(totalCost, lineCost, 4);
  }

  return {
    allocations,
    totalConsumedQty: formatScaledDecimal(totalConsumed, 4),
    totalCost,
    shortfallQty: formatScaledDecimal(remainingToConsume, 4),
    isFullySatisfied: remainingToConsume === zeroQty,
  };
}

export interface LandedCostLayerTarget {
  id: string;
  originalQty: string; // scale 4
  remainingQty: string; // scale 4
  originalUnitCost: string; // scale 6
  effectiveUnitCost: string; // scale 6
  productWeightKg: string | null; // scale 4
  productVolumeM3: string | null; // scale 4
}

export interface LandedCostLayerAllocation {
  targetLayerId: string;
  basisValue: string; // scale 6
  allocatedAmount: string; // scale 4
  unitCostIncrement: string; // scale 6
  newEffectiveUnitCost: string; // scale 6
  inventoryValueDelta: string; // scale 4 (remainingQty * unitCostIncrement)
}

/**
 * Allocates a landed cost total deterministically across target cost layers.
 * Rounding residual (total - sum(allocated)) is assigned to the largest-basis
 * layer (tie-break by targetLayerId ASC) so allocations sum to total exactly.
 */
export function allocateLandedCostAcrossLayers(
  layers: readonly LandedCostLayerTarget[],
  totalAmountToAllocate: string,
  method: LandedCostAllocationMethodInput,
): LandedCostLayerAllocation[] {
  if (layers.length === 0) {
    throw new Error("At least one target cost layer is required for landed cost allocation.");
  }

  const totalScaled = parseScaledDecimal(totalAmountToAllocate, 4);
  if (totalScaled <= BigInt(0)) {
    throw new RangeError("Landed cost total amount must be strictly greater than zero.");
  }

  // Deterministic layer ordering
  const ordered = [...layers].sort((a, b) => a.id.localeCompare(b.id));

  // Compute raw basis per layer at scale 6
  const bases: Array<{ layer: LandedCostLayerTarget; basisStr: string; basisScaled: bigint }> = [];
  let totalBasisScaled = BigInt(0);

  for (const layer of ordered) {
    let basisStr: string;
    switch (method) {
      case "QUANTITY":
        basisStr = addDecimalStrings("0", layer.originalQty, 6);
        break;
      case "VALUE":
        basisStr = multiplyDecimalStringsHalfUp(
          layer.originalQty,
          layer.originalUnitCost,
          4,
          6,
          6,
        );
        break;
      case "WEIGHT":
        if (!layer.productWeightKg || compareDecimalStrings(layer.productWeightKg, "0", 4) <= 0) {
          throw new Error(`MISSING_WEIGHT:${layer.id}`);
        }
        basisStr = multiplyDecimalStringsHalfUp(
          layer.originalQty,
          layer.productWeightKg,
          4,
          4,
          6,
        );
        break;
      case "VOLUME":
        if (!layer.productVolumeM3 || compareDecimalStrings(layer.productVolumeM3, "0", 4) <= 0) {
          throw new Error(`MISSING_VOLUME:${layer.id}`);
        }
        basisStr = multiplyDecimalStringsHalfUp(
          layer.originalQty,
          layer.productVolumeM3,
          4,
          4,
          6,
        );
        break;
    }

    const basisScaled = parseScaledDecimal(basisStr, 6);
    if (basisScaled < BigInt(0)) {
      throw new RangeError("Landed cost basis value cannot be negative.");
    }
    totalBasisScaled += basisScaled;
    bases.push({ layer, basisStr, basisScaled });
  }

  if (totalBasisScaled <= BigInt(0)) {
    throw new Error(`ZERO_BASIS:${method}`);
  }

  const totalBasisStr = formatScaledDecimal(totalBasisScaled, 6);

  // Allocate proportionally with ROUND_HALF_UP to scale 4
  const provisional = bases.map((entry) => {
    const numerator = multiplyDecimalStringsHalfUp(
      totalAmountToAllocate,
      entry.basisStr,
      4,
      6,
      10,
    );
    const allocatedAmount = divideDecimalStringsHalfUp(
      numerator,
      totalBasisStr,
      10,
      6,
      4,
    );
    return { ...entry, allocatedAmount };
  });

  // Assign residual penny deterministically to largest basis (tie-break by id ASC, already sorted)
  let sumAllocated = "0.0000";
  let largestIdx = 0;
  for (let i = 0; i < provisional.length; i += 1) {
    sumAllocated = addDecimalStrings(sumAllocated, provisional[i].allocatedAmount, 4);
    if (provisional[i].basisScaled > provisional[largestIdx].basisScaled) {
      largestIdx = i;
    }
  }

  const residual = subtractDecimalStrings(totalAmountToAllocate, sumAllocated, 4);
  if (compareDecimalStrings(residual, "0.0000", 4) !== 0) {
    const adjusted = addDecimalStrings(
      provisional[largestIdx].allocatedAmount,
      residual,
      4,
    );
    if (compareDecimalStrings(adjusted, "0.0000", 4) < 0) {
      throw new RangeError("Landed cost residual adjustment produced a negative allocation.");
    }
    provisional[largestIdx].allocatedAmount = adjusted;
  }

  return provisional.map((entry) => {
    const origQty = entry.layer.originalQty;
    const unitCostIncrement = divideDecimalStringsHalfUp(
      entry.allocatedAmount,
      origQty,
      4,
      4,
      6,
    );
    const newEffectiveUnitCost = addDecimalStrings(
      entry.layer.effectiveUnitCost,
      unitCostIncrement,
      6,
    );
    const isFullyRemaining =
      compareDecimalStrings(entry.layer.remainingQty, entry.layer.originalQty, 4) === 0;
    const inventoryValueDelta = isFullyRemaining
      ? entry.allocatedAmount
      : multiplyDecimalStringsHalfUp(
          entry.layer.remainingQty,
          unitCostIncrement,
          4,
          6,
          4,
        );

    return {
      targetLayerId: entry.layer.id,
      basisValue: entry.basisStr,
      allocatedAmount: entry.allocatedAmount,
      unitCostIncrement,
      newEffectiveUnitCost,
      inventoryValueDelta,
    };
  });
}

export function computeLayerValuation(
  remainingQty: string,
  effectiveUnitCost: string,
): string {
  return multiplyDecimalStringsHalfUp(remainingQty, effectiveUnitCost, 4, 6, 4);
}

export function computeWeightedAverageUnitCost(
  totalQty: string,
  totalValue: string,
): string {
  if (compareDecimalStrings(totalQty, "0.0000", 4) <= 0) {
    return "0.000000";
  }
  return divideDecimalStringsHalfUp(totalValue, totalQty, 4, 4, 6);
}
