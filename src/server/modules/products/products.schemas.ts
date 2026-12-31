import { v } from "../../middleware/validate-request.ts";

export const listProductsQuerySchema = v.object({
  status: v.optional(v.enum(["ACTIVE", "ARCHIVED"])),
  categoryId: v.optional(v.string({ minLength: 1, maxLength: 64 })),
  search: v.optional(v.string({ maxLength: 100 })),
});

export const createProductSchema = v.object({
  sku: v.string({
    minLength: 1,
    maxLength: 64,
    pattern: /^[A-Za-z0-9._-]+$/,
    patternMessage:
      "SKU may contain only letters, digits, dots, underscores, and hyphens.",
  }),
  name: v.string({ minLength: 1, maxLength: 160 }),
  description: v.optional(v.nullable(v.string({ maxLength: 1000 }))),
  weightKg: v.optional(v.nullable(v.decimal({ positive: false, maxScale: 4 }))),
  volumeM3: v.optional(v.nullable(v.decimal({ positive: false, maxScale: 4 }))),
  reorderLevel: v.optional(v.decimal({ positive: false, maxScale: 4 })),
  categoryId: v.optional(v.nullable(v.string({ minLength: 1, maxLength: 64 }))),
  status: v.optional(v.enum(["ACTIVE", "ARCHIVED"])),
});

export const updateProductSchema = v.object({
  sku: v.optional(
    v.string({
      minLength: 1,
      maxLength: 64,
      pattern: /^[A-Za-z0-9._-]+$/,
      patternMessage:
        "SKU may contain only letters, digits, dots, underscores, and hyphens.",
    }),
  ),
  name: v.optional(v.string({ minLength: 1, maxLength: 160 })),
  description: v.optional(v.nullable(v.string({ maxLength: 1000 }))),
  weightKg: v.optional(v.nullable(v.decimal({ positive: false, maxScale: 4 }))),
  volumeM3: v.optional(v.nullable(v.decimal({ positive: false, maxScale: 4 }))),
  reorderLevel: v.optional(v.decimal({ positive: false, maxScale: 4 })),
  categoryId: v.optional(v.nullable(v.string({ minLength: 1, maxLength: 64 }))),
  status: v.optional(v.enum(["ACTIVE", "ARCHIVED"])),
});
