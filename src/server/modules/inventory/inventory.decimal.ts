import { Decimal } from "../../../generated/prisma-client/internal/prismaNamespace.ts";
import { ValidationError } from "../../shared/errors/app-error.ts";

export type DecimalInput = string | number | Decimal;

export const QUANTITY_SCALE = 4;
const MAX_QUANTITY = new Decimal("99999999999999.9999");
const DECIMAL_INPUT_PATTERN = /^\d{1,14}(?:\.\d{1,4})?$/;

/**
 * Parses and validates a positive inventory quantity (1..14 integer digits, up to 4 decimal places)
 * without using JavaScript floating-point arithmetic.
 */
export function parsePositiveQuantity(
  input: DecimalInput,
  field = "quantity",
): Decimal {
  let dec: Decimal;

  if (input instanceof Decimal) {
    dec = input;
  } else if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) {
      throw new ValidationError("Invalid inventory quantity.", [
        { field, message: "Quantity is required.", code: "INVALID_QUANTITY" },
      ]);
    }
    if (trimmed.startsWith("-")) {
      throw new ValidationError("Invalid inventory quantity.", [
        { field, message: "Quantity must be greater than zero.", code: "INVALID_QUANTITY" },
      ]);
    }
    if (!DECIMAL_INPUT_PATTERN.test(trimmed)) {
      throw new ValidationError("Invalid inventory quantity.", [
        {
          field,
          message: "Quantity must be a valid decimal with up to 4 decimal places.",
          code: "INVALID_DECIMAL_FORMAT",
        },
      ]);
    }
    dec = new Decimal(trimmed);
  } else if (typeof input === "number") {
    if (!Number.isFinite(input)) {
      throw new ValidationError("Invalid inventory quantity.", [
        { field, message: "Quantity must be a finite number.", code: "INVALID_QUANTITY" },
      ]);
    }
    const raw = String(input);
    if (raw.startsWith("-")) {
      throw new ValidationError("Invalid inventory quantity.", [
        { field, message: "Quantity must be greater than zero.", code: "INVALID_QUANTITY" },
      ]);
    }
    if (!DECIMAL_INPUT_PATTERN.test(raw)) {
      throw new ValidationError("Invalid inventory quantity.", [
        {
          field,
          message: "Quantity must be a valid decimal with up to 4 decimal places.",
          code: "INVALID_DECIMAL_FORMAT",
        },
      ]);
    }
    dec = new Decimal(raw);
  } else {
    throw new ValidationError("Invalid inventory quantity.", [
      { field, message: "Expected a valid decimal quantity.", code: "INVALID_TYPE" },
    ]);
  }

  if (!dec.isFinite() || dec.lte(0)) {
    throw new ValidationError("Invalid inventory quantity.", [
      { field, message: "Quantity must be greater than zero.", code: "INVALID_QUANTITY" },
    ]);
  }

  if (dec.decimalPlaces() > QUANTITY_SCALE || dec.gt(MAX_QUANTITY)) {
    throw new ValidationError("Invalid inventory quantity.", [
      {
        field,
        message: "Quantity exceeds maximum DECIMAL(18,4) precision or scale.",
        code: "INVALID_DECIMAL_FORMAT",
      },
    ]);
  }

  return dec;
}

export function toDecimal(value: DecimalInput): Decimal {
  if (value instanceof Decimal) {
    return value;
  }
  return new Decimal(typeof value === "string" ? value.trim() : String(value));
}

export function formatDecimal(value: DecimalInput): string {
  return toDecimal(value).toFixed(QUANTITY_SCALE);
}
