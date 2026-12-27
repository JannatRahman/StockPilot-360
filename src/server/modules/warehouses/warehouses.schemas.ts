import { v } from "../../middleware/validate-request.ts";

export const listWarehousesQuerySchema = v.object({
  isActive: v.optional(v.boolean({ coerce: true })),
  search: v.optional(v.string({ maxLength: 100 })),
});

export const createWarehouseSchema = v.object({
  code: v.string({
    minLength: 1,
    maxLength: 32,
    pattern: /^[A-Za-z0-9._-]+$/,
    patternMessage:
      "Warehouse code may contain only letters, digits, dots, underscores, and hyphens.",
  }),
  name: v.string({ minLength: 1, maxLength: 120 }),
  isActive: v.optional(v.boolean()),
});

export const updateWarehouseSchema = v.object({
  code: v.optional(
    v.string({
      minLength: 1,
      maxLength: 32,
      pattern: /^[A-Za-z0-9._-]+$/,
      patternMessage:
        "Warehouse code may contain only letters, digits, dots, underscores, and hyphens.",
    }),
  ),
  name: v.optional(v.string({ minLength: 1, maxLength: 120 })),
  isActive: v.optional(v.boolean()),
});
