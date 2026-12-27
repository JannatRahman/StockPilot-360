export type RoleKey =
  | "SUPER_ADMIN"
  | "OWNER"
  | "ADMIN"
  | "INVENTORY_MANAGER"
  | "WAREHOUSE_MANAGER"
  | "PROCUREMENT_OFFICER"
  | "SALES_MANAGER"
  | "FINANCE_OFFICER"
  | "VIEWER"
  | "AUDITOR";

export const READ_ONLY_ROLES: ReadonlySet<RoleKey> = new Set<RoleKey>([
  "VIEWER",
  "AUDITOR",
]);

export const SALES_MUTATION_ROLES: ReadonlySet<RoleKey> = new Set<RoleKey>([
  "SUPER_ADMIN",
  "OWNER",
  "ADMIN",
  "SALES_MANAGER",
  "WAREHOUSE_MANAGER",
]);

export const VALID_ROLES: ReadonlySet<string> = new Set<string>([
  "SUPER_ADMIN",
  "OWNER",
  "ADMIN",
  "INVENTORY_MANAGER",
  "WAREHOUSE_MANAGER",
  "PROCUREMENT_OFFICER",
  "SALES_MANAGER",
  "FINANCE_OFFICER",
  "VIEWER",
  "AUDITOR",
]);

export interface TenantSession {
  userId: string;
  userName: string;
  organizationId: string;
  role: RoleKey;
}
