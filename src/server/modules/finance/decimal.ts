/**
 * Exact scaled BigInt decimal arithmetic helper (zero JS floating-point drift).
 * All monetary amounts in StockPilot 360 Phase 5F use fixed-point decimal strings.
 */

const DECIMAL_PATTERN = /^-?\d+(?:\.\d+)?$/;

export function parseScaledDecimal(input: string, scale: number): bigint {
  if (!Number.isInteger(scale) || scale < 0 || scale > 12) {
    throw new RangeError(`Invalid decimal scale: ${scale}`);
  }
  const trimmed = input.trim();
  if (!DECIMAL_PATTERN.test(trimmed)) {
    throw new Error(`Invalid decimal string: "${input}"`);
  }

  const negative = trimmed.startsWith("-");
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [intPart, fracPart = ""] = unsigned.split(".");

  if (fracPart.length <= scale) {
    const paddedFrac = fracPart.padEnd(scale, "0");
    const magnitude = BigInt(`${intPart}${paddedFrac}`);
    return negative ? -magnitude : magnitude;
  }

  // Round half up when truncating excess fractional digits
  const kept = fracPart.slice(0, scale);
  const nextDigit = Number(fracPart[scale]);
  let magnitude = BigInt(`${intPart}${kept}`);
  if (nextDigit >= 5) {
    magnitude += BigInt(1);
  }
  return negative ? -magnitude : magnitude;
}

export function formatScaledDecimal(value: bigint, scale: number): string {
  const negative = value < BigInt(0);
  const abs = negative ? -value : value;
  const factor = BigInt(10) ** BigInt(scale);
  const intPart = abs / factor;
  const fracPart = abs % factor;
  if (scale === 0) {
    return `${negative ? "-" : ""}${intPart.toString()}`;
  }
  return `${negative ? "-" : ""}${intPart.toString()}.${fracPart
    .toString()
    .padStart(scale, "0")}`;
}

export function addDecimalStrings(a: string, b: string, scale = 4): string {
  return formatScaledDecimal(
    parseScaledDecimal(a, scale) + parseScaledDecimal(b, scale),
    scale,
  );
}

export function subtractDecimalStrings(a: string, b: string, scale = 4): string {
  return formatScaledDecimal(
    parseScaledDecimal(a, scale) - parseScaledDecimal(b, scale),
    scale,
  );
}

export function compareDecimalStrings(a: string, b: string, scale = 4): -1 | 0 | 1 {
  const x = parseScaledDecimal(a, scale);
  const y = parseScaledDecimal(b, scale);
  if (x < y) return -1;
  if (x > y) return 1;
  return 0;
}

export function multiplyDecimalStringsHalfUp(
  a: string,
  b: string,
  inputScaleA: number,
  inputScaleB: number,
  outputScale: number,
): string {
  const x = parseScaledDecimal(a, inputScaleA);
  const y = parseScaledDecimal(b, inputScaleB);
  const product = x * y;
  const totalScale = inputScaleA + inputScaleB;

  if (outputScale >= totalScale) {
    return formatScaledDecimal(
      product * BigInt(10) ** BigInt(outputScale - totalScale),
      outputScale,
    );
  }

  const drop = totalScale - outputScale;
  const divisor = BigInt(10) ** BigInt(drop);
  const negative = product < BigInt(0);
  const abs = negative ? -product : product;
  let quotient = abs / divisor;
  const remainder = abs % divisor;
  if (remainder * BigInt(2) >= divisor) {
    quotient += BigInt(1);
  }
  return formatScaledDecimal(negative ? -quotient : quotient, outputScale);
}

export function divideDecimalStringsHalfUp(
  numerator: string,
  denominator: string,
  inputScaleNum: number,
  inputScaleDen: number,
  outputScale: number,
): string {
  const num = parseScaledDecimal(numerator, inputScaleNum);
  const den = parseScaledDecimal(denominator, inputScaleDen);
  if (den === BigInt(0)) {
    throw new RangeError("Division by zero in decimal calculation.");
  }

  const negative = (num < BigInt(0)) !== (den < BigInt(0));
  const absNum = num < BigInt(0) ? -num : num;
  const absDen = den < BigInt(0) ? -den : den;

  const scaleShift = outputScale + inputScaleDen - inputScaleNum;
  const scaledNum =
    scaleShift >= 0
      ? absNum * BigInt(10) ** BigInt(scaleShift)
      : absNum;
  const scaledDen =
    scaleShift < 0
      ? absDen * BigInt(10) ** BigInt(-scaleShift)
      : absDen;

  let quotient = scaledNum / scaledDen;
  const remainder = scaledNum % scaledDen;
  if (remainder * BigInt(2) >= scaledDen) {
    quotient += BigInt(1);
  }
  return formatScaledDecimal(negative ? -quotient : quotient, outputScale);
}
