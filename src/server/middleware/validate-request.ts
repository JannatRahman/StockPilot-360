import { Decimal } from "../../generated/prisma-client/internal/prismaNamespace.ts";
import type { ApiErrorDetail } from "../../types/api.ts";
import { BadRequestError, ValidationError } from "../shared/errors/app-error.ts";

export interface ValidationFailure {
  ok: false;
  issues: ApiErrorDetail[];
}

export interface ValidationSuccess<T> {
  ok: true;
  value: T;
}

export type ValidationOutcome<T> = ValidationSuccess<T> | ValidationFailure;

export interface Validator<T> {
  parse(input: unknown, path?: string): ValidationOutcome<T>;
}

export type InferValidated<V> = V extends Validator<infer T> ? T : never;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function issue(
  field: string | undefined,
  message: string,
  code = "INVALID_VALUE",
): ApiErrorDetail {
  return field ? { field, message, code } : { message, code };
}

export const v = {
  string(options?: {
    trim?: boolean;
    minLength?: number;
    maxLength?: number;
    pattern?: RegExp;
    patternMessage?: string;
  }): Validator<string> {
    return {
      parse(input, path) {
        if (typeof input !== "string") {
          return {
            ok: false,
            issues: [issue(path, "Expected a string.", "INVALID_TYPE")],
          };
        }

        const value = options?.trim === false ? input : input.trim();

        if (options?.minLength !== undefined && value.length < options.minLength) {
          return {
            ok: false,
            issues: [
              issue(
                path,
                options.minLength === 1
                  ? "This field is required."
                  : `Must be at least ${options.minLength} characters.`,
                "TOO_SHORT",
              ),
            ],
          };
        }

        if (options?.maxLength !== undefined && value.length > options.maxLength) {
          return {
            ok: false,
            issues: [
              issue(
                path,
                `Must be at most ${options.maxLength} characters.`,
                "TOO_LONG",
              ),
            ],
          };
        }

        if (options?.pattern && !options.pattern.test(value)) {
          return {
            ok: false,
            issues: [
              issue(
                path,
                options.patternMessage ?? "Invalid format.",
                "INVALID_FORMAT",
              ),
            ],
          };
        }

        return { ok: true, value };
      },
    };
  },

  number(options?: {
    min?: number;
    max?: number;
    integer?: boolean;
    coerce?: boolean;
  }): Validator<number> {
    return {
      parse(input, path) {
        let numericValue: unknown = input;
        if (options?.coerce && typeof input === "string" && input.trim() !== "") {
          numericValue = Number(input.trim());
        }

        if (typeof numericValue !== "number" || !Number.isFinite(numericValue)) {
          return {
            ok: false,
            issues: [issue(path, "Expected a valid number.", "INVALID_TYPE")],
          };
        }

        if (options?.integer && !Number.isInteger(numericValue)) {
          return {
            ok: false,
            issues: [issue(path, "Expected an integer.", "NOT_INTEGER")],
          };
        }

        if (options?.min !== undefined && numericValue < options.min) {
          return {
            ok: false,
            issues: [issue(path, `Must be at least ${options.min}.`, "TOO_SMALL")],
          };
        }

        if (options?.max !== undefined && numericValue > options.max) {
          return {
            ok: false,
            issues: [issue(path, `Must be at most ${options.max}.`, "TOO_LARGE")],
          };
        }

        return { ok: true, value: numericValue };
      },
    };
  },

  decimal(options?: {
    positive?: boolean;
    maxScale?: number;
    maxIntegerDigits?: number;
  }): Validator<string> {
    const maxScale = options?.maxScale ?? 4;
    const maxIntegerDigits = options?.maxIntegerDigits ?? 14;
    const formatPattern = new RegExp(`^\\d{1,${maxIntegerDigits}}(?:\\.\\d{1,${maxScale}})?$`);

    return {
      parse(input, path) {
        let raw: string;
        if (typeof input === "string") {
          raw = input.trim();
        } else if (typeof input === "number") {
          if (!Number.isFinite(input)) {
            return {
              ok: false,
              issues: [issue(path, "Expected a valid decimal quantity.", "INVALID_TYPE")],
            };
          }
          raw = String(input);
        } else {
          return {
            ok: false,
            issues: [issue(path, "Expected a decimal string or number.", "INVALID_TYPE")],
          };
        }

        if (!raw) {
          return {
            ok: false,
            issues: [issue(path, "Quantity is required.", "TOO_SHORT")],
          };
        }

        if (raw.startsWith("-")) {
          return {
            ok: false,
            issues: [issue(path, "Quantity must not be negative.", "INVALID_QUANTITY")],
          };
        }

        if (!formatPattern.test(raw)) {
          return {
            ok: false,
            issues: [
              issue(
                path,
                `Quantity must be a valid decimal with up to ${maxScale} decimal places.`,
                "INVALID_DECIMAL_FORMAT",
              ),
            ],
          };
        }

        let dec: Decimal;
        try {
          dec = new Decimal(raw);
        } catch {
          return {
            ok: false,
            issues: [issue(path, "Expected a valid decimal value.", "INVALID_DECIMAL_FORMAT")],
          };
        }

        if ((options?.positive ?? true) && !dec.gt(0)) {
          return {
            ok: false,
            issues: [issue(path, "Quantity must be greater than zero.", "INVALID_QUANTITY")],
          };
        }

        return { ok: true, value: dec.toFixed(maxScale) };
      },
    };
  },

  boolean(options?: { coerce?: boolean }): Validator<boolean> {
    return {
      parse(input, path) {
        if (options?.coerce && typeof input === "string") {
          const normalized = input.trim().toLowerCase();
          if (normalized === "true") {
            return { ok: true, value: true };
          }
          if (normalized === "false") {
            return { ok: true, value: false };
          }
        }

        if (typeof input !== "boolean") {
          return {
            ok: false,
            issues: [issue(path, "Expected a boolean.", "INVALID_TYPE")],
          };
        }
        return { ok: true, value: input };
      },
    };
  },

  enum<const Values extends readonly [string, ...string[]]>(
    allowed: Values,
  ): Validator<Values[number]> {
    return {
      parse(input, path) {
        if (typeof input !== "string" || !allowed.includes(input)) {
          return {
            ok: false,
            issues: [
              issue(
                path,
                `Expected one of: ${allowed.join(", ")}.`,
                "INVALID_ENUM",
              ),
            ],
          };
        }
        return { ok: true, value: input as Values[number] };
      },
    };
  },

  optional<T>(inner: Validator<T>): Validator<T | undefined> {
    return {
      parse(input, path) {
        if (input === undefined) {
          return { ok: true, value: undefined };
        }
        return inner.parse(input, path);
      },
    };
  },

  nullable<T>(inner: Validator<T>): Validator<T | null> {
    return {
      parse(input, path) {
        if (input === null) {
          return { ok: true, value: null };
        }
        return inner.parse(input, path);
      },
    };
  },

  array<T>(
    itemValidator: Validator<T>,
    options?: { minLength?: number; maxLength?: number },
  ): Validator<T[]> {
    return {
      parse(input, path) {
        if (!Array.isArray(input)) {
          return {
            ok: false,
            issues: [issue(path, "Expected an array.", "INVALID_TYPE")],
          };
        }

        if (options?.minLength !== undefined && input.length < options.minLength) {
          return {
            ok: false,
            issues: [
              issue(
                path,
                `Must contain at least ${options.minLength} items.`,
                "TOO_SHORT",
              ),
            ],
          };
        }

        if (options?.maxLength !== undefined && input.length > options.maxLength) {
          return {
            ok: false,
            issues: [
              issue(
                path,
                `Must contain at most ${options.maxLength} items.`,
                "TOO_LONG",
              ),
            ],
          };
        }

        const results: T[] = [];
        const issues: ApiErrorDetail[] = [];

        for (let i = 0; i < input.length; i += 1) {
          const itemPath = path ? `${path}[${i}]` : `[${i}]`;
          const parsed = itemValidator.parse(input[i], itemPath);
          if (parsed.ok) {
            results.push(parsed.value);
          } else {
            issues.push(...parsed.issues);
          }
        }

        return issues.length > 0 ? { ok: false, issues } : { ok: true, value: results };
      },
    };
  },

  object<Shape extends Record<string, Validator<unknown>>>(
    shape: Shape,
  ): Validator<{ [K in keyof Shape]: InferValidated<Shape[K]> }> {
    return {
      parse(input, path) {
        if (!isPlainObject(input)) {
          return {
            ok: false,
            issues: [issue(path, "Expected an object.", "INVALID_TYPE")],
          };
        }

        const output: Record<string, unknown> = {};
        const issues: ApiErrorDetail[] = [];

        for (const [key, validator] of Object.entries(shape)) {
          const fieldPath = path ? `${path}.${key}` : key;
          const parsed = validator.parse(input[key], fieldPath);
          if (parsed.ok) {
            if (parsed.value !== undefined) {
              output[key] = parsed.value;
            }
          } else {
            issues.push(...parsed.issues);
          }
        }

        if (issues.length > 0) {
          return { ok: false, issues };
        }

        return {
          ok: true,
          value: output as { [K in keyof Shape]: InferValidated<Shape[K]> },
        };
      },
    };
  },
};

export function validateInput<T>(input: unknown, validator: Validator<T>): T {
  const outcome = validator.parse(input);
  if (!outcome.ok) {
    throw new ValidationError("Request validation failed.", outcome.issues);
  }
  return outcome.value;
}

export async function parseJsonBody<T>(
  request: Request,
  validator: Validator<T>,
): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch (error) {
    throw new BadRequestError("Invalid JSON request body.", undefined, error);
  }

  return validateInput(raw, validator);
}

export function validateSearchParams<T>(
  source: Request | URL | URLSearchParams,
  validator: Validator<T>,
): T {
  const params =
    source instanceof URLSearchParams
      ? source
      : source instanceof URL
        ? source.searchParams
        : new URL(source.url).searchParams;

  const record: Record<string, string> = {};
  for (const [key, value] of params.entries()) {
    record[key] = value;
  }

  return validateInput(record, validator);
}
