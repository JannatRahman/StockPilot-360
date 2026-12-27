import {
  PERMISSIONS,
  type KnownPermissionKey,
} from "../../../types/permission.ts";

export interface PermissionDefinition {
  key: KnownPermissionKey;
  description: string;
}

export const CANONICAL_PERMISSION_CATALOG: readonly PermissionDefinition[] = [
  {
    key: PERMISSIONS.ORGANIZATION_READ,
    description: "View organization profile and settings.",
  },
  {
    key: PERMISSIONS.ORGANIZATION_UPDATE,
    description: "Update organization profile and configuration.",
  },
  {
    key: PERMISSIONS.MEMBERSHIP_READ,
    description: "View organization members and invitations.",
  },
  {
    key: PERMISSIONS.MEMBERSHIP_INVITE,
    description: "Send and revoke organization invitations.",
  },
  {
    key: PERMISSIONS.MEMBERSHIP_MANAGE,
    description: "Update member status, roles, and remove members.",
  },
  {
    key: PERMISSIONS.ROLE_READ,
    description: "View organization roles and permission mappings.",
  },
  {
    key: PERMISSIONS.ROLE_MANAGE,
    description: "Create, update, and delete custom organization roles.",
  },
  {
    key: PERMISSIONS.CATEGORY_READ,
    description: "View product categories.",
  },
  {
    key: PERMISSIONS.CATEGORY_CREATE,
    description: "Create product categories.",
  },
  {
    key: PERMISSIONS.CATEGORY_UPDATE,
    description: "Update product categories.",
  },
  {
    key: PERMISSIONS.CATEGORY_DELETE,
    description: "Delete product categories.",
  },
  {
    key: PERMISSIONS.PRODUCT_READ,
    description: "View product catalog and SKU details.",
  },
  {
    key: PERMISSIONS.PRODUCT_CREATE,
    description: "Create products.",
  },
  {
    key: PERMISSIONS.PRODUCT_UPDATE,
    description: "Update products and archive status.",
  },
  {
    key: PERMISSIONS.PRODUCT_DELETE,
    description: "Delete unreferenced products.",
  },
  {
    key: PERMISSIONS.PRODUCT_WRITE,
    description: "Create and update products.",
  },
  {
    key: PERMISSIONS.PRODUCT_ARCHIVE,
    description: "Archive products.",
  },
  {
    key: PERMISSIONS.WAREHOUSE_READ,
    description: "View warehouses and storage status.",
  },
  {
    key: PERMISSIONS.WAREHOUSE_CREATE,
    description: "Create warehouses.",
  },
  {
    key: PERMISSIONS.WAREHOUSE_UPDATE,
    description: "Update and deactivate warehouses.",
  },
  {
    key: PERMISSIONS.WAREHOUSE_DELETE,
    description: "Delete unreferenced warehouses.",
  },
  {
    key: PERMISSIONS.WAREHOUSE_WRITE,
    description: "Create, update, and deactivate warehouses.",
  },
  {
    key: PERMISSIONS.INVENTORY_READ,
    description: "View inventory balances and stock movements.",
  },
  {
    key: PERMISSIONS.INVENTORY_ADJUST,
    description: "Record opening stock, inbound, outbound, and adjustments.",
  },
  {
    key: PERMISSIONS.INVENTORY_TRANSFER,
    description: "Transfer stock between warehouses.",
  },
  {
    key: PERMISSIONS.PROCUREMENT_READ,
    description: "View suppliers and purchase orders.",
  },
  {
    key: PERMISSIONS.PROCUREMENT_WRITE,
    description: "Create and manage suppliers and purchase orders.",
  },
  {
    key: PERMISSIONS.PROCUREMENT_RECEIVE,
    description: "Record goods received notes against purchase orders.",
  },
  {
    key: PERMISSIONS.SALES_READ,
    description: "View customers and sales orders.",
  },
  {
    key: PERMISSIONS.SALES_WRITE,
    description: "Create and manage customers and sales orders.",
  },
  {
    key: PERMISSIONS.SALES_FULFILL,
    description: "Fulfill and dispatch sales orders.",
  },
  {
    key: PERMISSIONS.REPORT_READ,
    description: "View operational and valuation reports.",
  },
  {
    key: PERMISSIONS.AUDIT_READ,
    description: "View organization audit logs.",
  },
  {
    key: PERMISSIONS.BILLING_MANAGE,
    description: "Manage organization subscription and billing checkout.",
  },
];

export interface DefaultRoleTemplate {
  key: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissionKeys: readonly KnownPermissionKey[];
}

export const OWNER_ROLE_KEY = "owner";

export const DEFAULT_TENANT_ROLE_TEMPLATES: readonly DefaultRoleTemplate[] = [
  {
    key: OWNER_ROLE_KEY,
    name: "Organization Owner",
    description: "Full administrative, operational, and billing control.",
    isSystem: true,
    permissionKeys: CANONICAL_PERMISSION_CATALOG.map((p) => p.key),
  },
  {
    key: "admin",
    name: "Organization Admin",
    description: "Manage members, roles, and operational settings.",
    isSystem: true,
    permissionKeys: [
      PERMISSIONS.ORGANIZATION_READ,
      PERMISSIONS.MEMBERSHIP_READ,
      PERMISSIONS.MEMBERSHIP_INVITE,
      PERMISSIONS.MEMBERSHIP_MANAGE,
      PERMISSIONS.ROLE_READ,
      PERMISSIONS.ROLE_MANAGE,
      PERMISSIONS.CATEGORY_READ,
      PERMISSIONS.CATEGORY_CREATE,
      PERMISSIONS.CATEGORY_UPDATE,
      PERMISSIONS.CATEGORY_DELETE,
      PERMISSIONS.PRODUCT_READ,
      PERMISSIONS.PRODUCT_CREATE,
      PERMISSIONS.PRODUCT_UPDATE,
      PERMISSIONS.PRODUCT_DELETE,
      PERMISSIONS.PRODUCT_WRITE,
      PERMISSIONS.PRODUCT_ARCHIVE,
      PERMISSIONS.WAREHOUSE_READ,
      PERMISSIONS.WAREHOUSE_CREATE,
      PERMISSIONS.WAREHOUSE_UPDATE,
      PERMISSIONS.WAREHOUSE_DELETE,
      PERMISSIONS.WAREHOUSE_WRITE,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.INVENTORY_ADJUST,
      PERMISSIONS.INVENTORY_TRANSFER,
      PERMISSIONS.PROCUREMENT_READ,
      PERMISSIONS.PROCUREMENT_WRITE,
      PERMISSIONS.PROCUREMENT_RECEIVE,
      PERMISSIONS.SALES_READ,
      PERMISSIONS.SALES_WRITE,
      PERMISSIONS.SALES_FULFILL,
      PERMISSIONS.REPORT_READ,
      PERMISSIONS.AUDIT_READ,
    ],
  },
  {
    key: "inventory_manager",
    name: "Inventory Manager",
    description: "Manage product catalog, categories, and inventory adjustments.",
    isSystem: true,
    permissionKeys: [
      PERMISSIONS.ORGANIZATION_READ,
      PERMISSIONS.CATEGORY_READ,
      PERMISSIONS.CATEGORY_CREATE,
      PERMISSIONS.CATEGORY_UPDATE,
      PERMISSIONS.CATEGORY_DELETE,
      PERMISSIONS.PRODUCT_READ,
      PERMISSIONS.PRODUCT_CREATE,
      PERMISSIONS.PRODUCT_UPDATE,
      PERMISSIONS.PRODUCT_DELETE,
      PERMISSIONS.PRODUCT_WRITE,
      PERMISSIONS.PRODUCT_ARCHIVE,
      PERMISSIONS.WAREHOUSE_READ,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.INVENTORY_ADJUST,
      PERMISSIONS.INVENTORY_TRANSFER,
      PERMISSIONS.REPORT_READ,
    ],
  },
  {
    key: "warehouse_manager",
    name: "Warehouse Manager",
    description: "Manage warehouses, transfers, receiving, and fulfillment.",
    isSystem: true,
    permissionKeys: [
      PERMISSIONS.ORGANIZATION_READ,
      PERMISSIONS.CATEGORY_READ,
      PERMISSIONS.PRODUCT_READ,
      PERMISSIONS.WAREHOUSE_READ,
      PERMISSIONS.WAREHOUSE_CREATE,
      PERMISSIONS.WAREHOUSE_UPDATE,
      PERMISSIONS.WAREHOUSE_DELETE,
      PERMISSIONS.WAREHOUSE_WRITE,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.INVENTORY_ADJUST,
      PERMISSIONS.INVENTORY_TRANSFER,
      PERMISSIONS.PROCUREMENT_READ,
      PERMISSIONS.PROCUREMENT_RECEIVE,
      PERMISSIONS.SALES_READ,
      PERMISSIONS.SALES_FULFILL,
      PERMISSIONS.REPORT_READ,
    ],
  },
  {
    key: "procurement_officer",
    name: "Procurement Officer",
    description: "Manage suppliers, purchase orders, and receiving.",
    isSystem: true,
    permissionKeys: [
      PERMISSIONS.ORGANIZATION_READ,
      PERMISSIONS.CATEGORY_READ,
      PERMISSIONS.PRODUCT_READ,
      PERMISSIONS.WAREHOUSE_READ,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.PROCUREMENT_READ,
      PERMISSIONS.PROCUREMENT_WRITE,
      PERMISSIONS.PROCUREMENT_RECEIVE,
      PERMISSIONS.REPORT_READ,
    ],
  },
  {
    key: "sales_manager",
    name: "Sales Manager",
    description: "Manage customers, sales orders, and fulfillment.",
    isSystem: true,
    permissionKeys: [
      PERMISSIONS.ORGANIZATION_READ,
      PERMISSIONS.CATEGORY_READ,
      PERMISSIONS.PRODUCT_READ,
      PERMISSIONS.WAREHOUSE_READ,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.SALES_READ,
      PERMISSIONS.SALES_WRITE,
      PERMISSIONS.SALES_FULFILL,
      PERMISSIONS.REPORT_READ,
    ],
  },
  {
    key: "finance_officer",
    name: "Finance Officer",
    description: "Access financial valuation reports, audit logs, and billing.",
    isSystem: true,
    permissionKeys: [
      PERMISSIONS.ORGANIZATION_READ,
      PERMISSIONS.CATEGORY_READ,
      PERMISSIONS.PRODUCT_READ,
      PERMISSIONS.WAREHOUSE_READ,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.PROCUREMENT_READ,
      PERMISSIONS.SALES_READ,
      PERMISSIONS.REPORT_READ,
      PERMISSIONS.AUDIT_READ,
      PERMISSIONS.BILLING_MANAGE,
    ],
  },
  {
    key: "viewer_auditor",
    name: "Viewer / Auditor",
    description: "Read-only access to operational and audit records.",
    isSystem: true,
    permissionKeys: [
      PERMISSIONS.ORGANIZATION_READ,
      PERMISSIONS.MEMBERSHIP_READ,
      PERMISSIONS.ROLE_READ,
      PERMISSIONS.CATEGORY_READ,
      PERMISSIONS.PRODUCT_READ,
      PERMISSIONS.WAREHOUSE_READ,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.PROCUREMENT_READ,
      PERMISSIONS.SALES_READ,
      PERMISSIONS.REPORT_READ,
      PERMISSIONS.AUDIT_READ,
    ],
  },
];

export interface PermissionSeedClient {
  permission: {
    createMany(args: {
      data: { key: string; description: string }[];
      skipDuplicates: boolean;
    }): Promise<unknown>;
    findMany(args?: {
      where?: { key?: { in: string[] } };
      orderBy?: { key: "asc" | "desc" };
    }): Promise<Array<{ id: string; key: string; description: string }>>;
  };
}

export interface RoleSeedClient extends PermissionSeedClient {
  role: {
    create(args: {
      data: {
        organizationId: string;
        key: string;
        name: string;
        description: string;
        isSystem: boolean;
      };
    }): Promise<{ id: string; organizationId: string; key: string; name: string }>;
  };
  rolePermission: {
    createMany(args: {
      data: Array<{ roleId: string; permissionId: string }>;
      skipDuplicates: boolean;
    }): Promise<unknown>;
  };
}

/**
 * Ensures all canonical global Permission rows exist idempotently.
 */
export async function ensureCanonicalPermissions(
  db: PermissionSeedClient,
): Promise<Map<string, { id: string; key: string; description: string }>> {
  await db.permission.createMany({
    data: CANONICAL_PERMISSION_CATALOG.map((item) => ({
      key: item.key,
      description: item.description,
    })),
    skipDuplicates: true,
  });

  const rows = await db.permission.findMany({
    orderBy: { key: "asc" },
  });

  return new Map(rows.map((row) => [row.key, row]));
}

/**
 * Seeds default tenant-scoped roles and permission bindings for a new organization.
 */
export async function seedDefaultTenantRoles(
  db: RoleSeedClient,
  organizationId: string,
): Promise<{
  ownerRoleId: string;
  roles: Array<{ id: string; key: string; name: string }>;
}> {
  const permissionMap = await ensureCanonicalPermissions(db);
  const createdRoles: Array<{ id: string; key: string; name: string }> = [];
  let ownerRoleId: string | null = null;

  for (const template of DEFAULT_TENANT_ROLE_TEMPLATES) {
    const role = await db.role.create({
      data: {
        organizationId,
        key: template.key,
        name: template.name,
        description: template.description,
        isSystem: template.isSystem,
      },
    });

    const permissionBindings = template.permissionKeys
      .map((key) => permissionMap.get(key))
      .filter((perm): perm is { id: string; key: string; description: string } => Boolean(perm))
      .map((perm) => ({
        roleId: role.id,
        permissionId: perm.id,
      }));

    if (permissionBindings.length > 0) {
      await db.rolePermission.createMany({
        data: permissionBindings,
        skipDuplicates: true,
      });
    }

    createdRoles.push({ id: role.id, key: role.key, name: role.name });
    if (template.key === OWNER_ROLE_KEY) {
      ownerRoleId = role.id;
    }
  }

  if (!ownerRoleId) {
    throw new Error("Owner role template was not seeded.");
  }

  return { ownerRoleId, roles: createdRoles };
}

export async function listPermissions(): Promise<
  Array<{ id: string; key: string; description: string }>
> {
  const { prisma } = await import("../../shared/database/prisma.ts");
  const existing = await prisma.permission.findMany({
    orderBy: { key: "asc" },
  });

  if (existing.length > 0) {
    return existing;
  }

  return CANONICAL_PERMISSION_CATALOG.map((item) => ({
    id: item.key,
    key: item.key,
    description: item.description,
  }));
}
