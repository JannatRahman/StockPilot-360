import { v } from "../../middleware/validate-request.ts";

const CUSTOMER_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const listCustomersQuerySchema = v.object({
  search: v.optional(v.string({ maxLength: 100 })),
  isActive: v.optional(v.boolean({ coerce: true })),
});

export const createCustomerSchema = v.object({
  name: v.string({ minLength: 1, maxLength: 120 }),
  email: v.optional(
    v.nullable(
      v.string({
        minLength: 3,
        maxLength: 254,
        pattern: CUSTOMER_EMAIL_PATTERN,
        patternMessage: "Email must be a valid email address.",
      }),
    ),
  ),
  phone: v.optional(v.nullable(v.string({ maxLength: 40 }))),
  address: v.optional(v.nullable(v.string({ maxLength: 300 }))),
  isActive: v.optional(v.boolean()),
});

export const updateCustomerSchema = v.object({
  name: v.optional(v.string({ minLength: 1, maxLength: 120 })),
  email: v.optional(
    v.nullable(
      v.string({
        minLength: 3,
        maxLength: 254,
        pattern: CUSTOMER_EMAIL_PATTERN,
        patternMessage: "Email must be a valid email address.",
      }),
    ),
  ),
  phone: v.optional(v.nullable(v.string({ maxLength: 40 }))),
  address: v.optional(v.nullable(v.string({ maxLength: 300 }))),
  isActive: v.optional(v.boolean()),
});
