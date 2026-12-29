import { v } from "../../middleware/validate-request.ts";

const SUPPLIER_CODE_PATTERN = /^[A-Za-z0-9._-]+$/;
const SUPPLIER_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const listSuppliersQuerySchema = v.object({
  isActive: v.optional(v.boolean({ coerce: true })),
  search: v.optional(v.string({ maxLength: 100 })),
});

export const createSupplierSchema = v.object({
  code: v.string({
    minLength: 1,
    maxLength: 32,
    pattern: SUPPLIER_CODE_PATTERN,
    patternMessage:
      "Supplier code may contain only letters, digits, dots, underscores, and hyphens.",
  }),
  name: v.string({ minLength: 1, maxLength: 120 }),
  email: v.optional(
    v.nullable(
      v.string({
        minLength: 3,
        maxLength: 254,
        pattern: SUPPLIER_EMAIL_PATTERN,
        patternMessage: "Email must be a valid email address.",
      }),
    ),
  ),
  phone: v.optional(v.nullable(v.string({ maxLength: 40 }))),
  address: v.optional(v.nullable(v.string({ maxLength: 300 }))),
  isActive: v.optional(v.boolean()),
});

export const updateSupplierSchema = v.object({
  code: v.optional(
    v.string({
      minLength: 1,
      maxLength: 32,
      pattern: SUPPLIER_CODE_PATTERN,
      patternMessage:
        "Supplier code may contain only letters, digits, dots, underscores, and hyphens.",
    }),
  ),
  name: v.optional(v.string({ minLength: 1, maxLength: 120 })),
  email: v.optional(
    v.nullable(
      v.string({
        minLength: 3,
        maxLength: 254,
        pattern: SUPPLIER_EMAIL_PATTERN,
        patternMessage: "Email must be a valid email address.",
      }),
    ),
  ),
  phone: v.optional(v.nullable(v.string({ maxLength: 40 }))),
  address: v.optional(v.nullable(v.string({ maxLength: 300 }))),
  isActive: v.optional(v.boolean()),
});
