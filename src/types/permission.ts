export const PERMISSIONS = {
  ORGANIZATION_READ: "organization:read",
  ORGANIZATION_UPDATE: "organization:update",
  MEMBERSHIP_READ: "membership:read",
  MEMBERSHIP_INVITE: "membership:invite",
  MEMBERSHIP_MANAGE: "membership:manage",
  ROLE_READ: "role:read",
  ROLE_MANAGE: "role:manage",
  CATEGORY_READ: "category:read",
  CATEGORY_CREATE: "category:create",
  CATEGORY_UPDATE: "category:update",
  CATEGORY_DELETE: "category:delete",
  PRODUCT_READ: "product:read",
  PRODUCT_CREATE: "product:create",
  PRODUCT_UPDATE: "product:update",
  PRODUCT_DELETE: "product:delete",
  PRODUCT_WRITE: "product:write",
  PRODUCT_ARCHIVE: "product:archive",
  WAREHOUSE_READ: "warehouse:read",
  WAREHOUSE_CREATE: "warehouse:create",
  WAREHOUSE_UPDATE: "warehouse:update",
  WAREHOUSE_DELETE: "warehouse:delete",
  WAREHOUSE_WRITE: "warehouse:write",
  INVENTORY_READ: "inventory:read",
  INVENTORY_ADJUST: "inventory:adjust",
  INVENTORY_TRANSFER: "inventory:transfer",
  PROCUREMENT_READ: "procurement:read",
  PROCUREMENT_WRITE: "procurement:write",
  PROCUREMENT_RECEIVE: "procurement:receive",
  SALES_READ: "sales:read",
  SALES_WRITE: "sales:write",
  SALES_FULFILL: "sales:fulfill",
  REPORT_READ: "report:read",
  AUDIT_READ: "audit:read",
  BILLING_MANAGE: "billing:manage",
} as const;

export type KnownPermissionKey =
  (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export type PermissionKey = KnownPermissionKey | (string & {});

export interface PermissionRequirement {
  allOf?: readonly PermissionKey[];
  anyOf?: readonly PermissionKey[];
}
