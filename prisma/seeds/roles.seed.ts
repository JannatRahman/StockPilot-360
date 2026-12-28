import type { PrismaClient } from "@/generated/prisma/client";
import {
  ORGANIZATION_PERMISSION_KEYS,
  type OrganizationPermissionKey,
} from "./permissions.seed";

/**
 * Organization-scoped role definitions — NO global SUPER_ADMIN role.
 * - OWNER: full org-level financial and purchase-order permissions.
 * - ADMIN: read-only financial summary access by default; sensitive perms must be explicitly assigned.
 * - FINANCE_OFFICER: zero implicit wildcard; receives only explicitly assigned permissions.
 * - PROCUREMENT_OFFICER: PO creation/submission/send/cancel via PURCHASE_ORDER_WRITE, never PO approval by default.
 * - INVENTORY_MANAGER: domain-specific read access only.
 * - VIEWER / AUDITOR: strictly read-only, permission-scoped.
 */
export const DEFAULT_ORG_ROLE_TEMPLATES: ReadonlyArray<{
  key: string;
  name: string;
  defaultPermissions: readonly OrganizationPermissionKey[];
}> = [
  {
    key: "OWNER",
    name: "Owner",
    defaultPermissions: ORGANIZATION_PERMISSION_KEYS,
  },
  {
    key: "ADMIN",
    name: "Admin",
    defaultPermissions: [
      "FINANCE_REPORT_READ",
      "AP_READ",
      "SUPPLIER_INVOICE_READ",
      "SUPPLIER_PAYMENT_READ",
      "INVENTORY_COST_READ",
    ],
  },
  {
    key: "FINANCE_OFFICER",
    name: "Finance Officer",
    defaultPermissions: [], // Explicitly assigned per organization policy
  },
  {
    key: "PROCUREMENT_OFFICER",
    name: "Procurement Officer",
    defaultPermissions: ["SUPPLIER_INVOICE_READ", "PURCHASE_ORDER_WRITE", "PURCHASE_REQUISITION_WRITE", "SUPPLIER_QUOTATION_WRITE", "PURCHASE_RETURN_WRITE"],
  },
  {
    key: "SALES_MANAGER",
    name: "Sales Manager",
    defaultPermissions: ["SALES_ORDER_WRITE", "SALES_FULFILLMENT_WRITE"],
  },
  {
    key: "WAREHOUSE_MANAGER",
    name: "Warehouse Manager",
    defaultPermissions: ["SALES_FULFILLMENT_WRITE", "STOCK_TRANSFER_WRITE", "STOCK_TRANSFER_DISPATCH", "STOCK_TRANSFER_RECEIVE"],
  },
  {
    key: "INVENTORY_MANAGER",
    name: "Inventory Manager",
    defaultPermissions: ["INVENTORY_COST_READ", "PURCHASE_RETURN_INSPECT", "STOCK_COUNT_WRITE", "STOCK_COUNT_APPROVE", "STOCK_COUNT_APPLY", "STOCK_TRANSFER_WRITE", "STOCK_TRANSFER_APPROVE", "STOCK_TRANSFER_DISPATCH", "STOCK_TRANSFER_RECEIVE"],
  },
  {
    key: "VIEWER",
    name: "Viewer",
    defaultPermissions: [
      "FINANCE_REPORT_READ",
      "AP_READ",
      "INVENTORY_COST_READ",
    ],
  },
  {
    key: "AUDITOR",
    name: "Auditor",
    defaultPermissions: [
      "FINANCE_REPORT_READ",
      "AP_READ",
      "SUPPLIER_INVOICE_READ",
      "SUPPLIER_PAYMENT_READ",
      "INVENTORY_COST_READ",
    ],
  },
];

export async function seedOrganizationRoles(
  prisma: PrismaClient,
  organizationId: string,
): Promise<number> {
  const permissions = await prisma.permission.findMany({
    where: { key: { in: [...ORGANIZATION_PERMISSION_KEYS] } },
  });
  const permByKey = new Map(permissions.map((p) => [p.key, p.id]));

  let rolesSeeded = 0;
  for (const template of DEFAULT_ORG_ROLE_TEMPLATES) {
    const role = await prisma.role.upsert({
      where: {
        organizationId_key: {
          organizationId,
          key: template.key,
        },
      },
      update: { name: template.name },
      create: {
        organizationId,
        key: template.key,
        name: template.name,
      },
    });

    for (const permKey of template.defaultPermissions) {
      const permissionId = permByKey.get(permKey);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId,
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId,
        },
      });
    }
    rolesSeeded += 1;
  }

  return rolesSeeded;
}
