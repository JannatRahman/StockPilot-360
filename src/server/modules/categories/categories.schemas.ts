import { v } from "../../middleware/validate-request.ts";

export const listCategoriesQuerySchema = v.object({
  search: v.optional(v.string({ maxLength: 100 })),
});

export const createCategorySchema = v.object({
  name: v.string({ minLength: 1, maxLength: 100 }),
  description: v.optional(v.nullable(v.string({ maxLength: 500 }))),
});

export const updateCategorySchema = v.object({
  name: v.optional(v.string({ minLength: 1, maxLength: 100 })),
  description: v.optional(v.nullable(v.string({ maxLength: 500 }))),
});
