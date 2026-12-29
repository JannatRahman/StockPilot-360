# StockPilot 360 — Phase 5E Read-Only Backend Audit

**Audit Date:** 2026-12-27  
**Repository Path Audited:** `D:\StockPilot-360` *(Note: Prompt referenced `C:\StockPilot-360`, which does not exist on this machine.)*  
**Git Branch:** `feat/sales-finance-auditor` (`c6a8fe1 merge: sync latest development`)  
**Worktree Status:** Clean (no uncommitted changes, no Git stashes)  
**Scope:** Read-only assessment prior to Phase 5F-2 (Financial Schema & Migrations). No code, schema, database, frontend, or `.env` files were modified during this audit.

---

## Executive Verdict

**Phase 5E Status: NOT COMPLETED (BLOCKED FOR PHASE 5F-2 MIGRATION).**

No prior Phase 5E audit document or Phase 5F-1 financial design report existed in the repository. Critical infrastructure and upstream domain prerequisites are missing before Phase 5F-2 PostgreSQL migrations or Phase 5F-3–5F-8 backend services can be safely implemented and tested against real PostgreSQL.

---

## 1. Runtime & Database Tooling Audit

| Component | Current State | Impact on Phase 5F |
| --- | --- | --- |
| `prisma` / `@prisma/client` | **Not installed** in `package.json` or `node_modules` | Cannot run `prisma validate`, `prisma generate`, or `prisma migrate` |
| `pg` / `@prisma/adapter-pg` | **Not installed** | Cannot connect Prisma 7 to PostgreSQL |
| `psql` CLI | **Not found** on PATH | Cannot execute PostgreSQL backups/restores locally |
| `vitest` / test runner | **Not installed** (despite `vitest.config.ts` existing) | Cannot execute unit/integration test suite |
| `zod` | Present transitively in `node_modules` only (not declared in `package.json`) | Should be declared explicitly before writing request validation schemas |
| `prisma.config.ts` | 1-line placeholder comment | Must be configured for Prisma 7 |
| `src/lib/prisma.ts` | Empty file (0 bytes) | No singleton Prisma client instance |
| `src/server/shared/database/prisma.ts` | 1-line placeholder comment | No singleton Prisma client instance |
| `src/generated/prisma/` | Does not exist | Prisma client has never been generated |
| `prisma/migrations/` | Contains `README.md` only | **Zero migrations exist** |

---

## 2. Prisma Schema Audit (`prisma/schema.prisma`)

Currently defined models (17 total):
- Identity/Auth: `User`, `Session`, `Account`, `Verification`
- Multi-tenancy & RBAC: `Organization`, `Membership`, `Role`, `Permission`, `MembershipRole`, `RolePermission`
- Catalog & Inventory Foundation: `Product`, `Warehouse`, `InventoryBalance`, `StockMovement`
- SaaS Billing: `OrganizationSubscription`, `SubscriptionPayment`, `StripeWebhookEvent`

### Missing Upstream Models Required by Phase 5F
Before foreign keys and composite tenant constraints can be created for financial documents, the following upstream entities do **not** exist in `prisma/schema.prisma`:
1. `Supplier` (referenced by `SupplierInvoice`, `SupplierPayment`, duplicate invoice constraint)
2. `PurchaseOrder` & `PurchaseOrderItem` (referenced by PO matching & line allocations)
3. `GoodsReceivedNote` (GRN) & `GoodsReceivedNoteItem` (referenced by GRN matching, quantity tolerances, landed-cost allocation, and FIFO layer creation)
4. `SalesOrder`, `SalesOrderItem`, & `Fulfillment` / `FulfillmentItem` (referenced by FIFO layer consumption and COGS)
5. `StockTransfer` / `StockTransferItem` (referenced by FIFO layer transfer preserving source cost)
6. `StockAdjustment` (referenced by adjustment cost events)
7. `AuditLog` (required for immutable financial, approval, and reversal audit trails)

### Schema Gaps on Existing Models
- `Organization`: Missing `baseCurrency`, `timezone`, `priceVarianceTolerancePct`, `qtyTolerancePct`, `baseCurrencyLockedAt`, and approval threshold configuration.
- `Product`: Has `@@unique([organizationId, id])` (good for tenant-aware composite FKs), missing optional `weight`/`volume` attributes if weight/volume landed-cost allocation is used.
- `Warehouse`: Has `@@unique([organizationId, id])` (good for tenant-aware composite FKs).
- `StockMovement`: Append-oriented ledger without `idempotencyKey`, `unitCost`, `currency`, or `createdByUserId`. Uses `Decimal(18, 4)` for quantity.
- `Permission` / `Role`: Schema supports org-scoped roles & permissions, **but** `prisma/seeds/permissions.seed.ts` and `prisma/seeds/roles.seed.ts` are still 1-line placeholder comments.

---

## 3. Authentication, Authorization & Tenant Isolation Findings

| Finding | Severity | Location | Details |
| --- | --- | --- | --- |
| **Header-trusted tenant auth** | **Critical** | `src/server/middleware/authorize.ts` | `requireTenantSession()` currently reads `x-organization-id`, `x-user-id`, and `x-user-role` directly from request headers. Headers are client-spoofable and must **never** be used as a production auth boundary. Must resolve session & active `Membership` + `RolePermission` from Better Auth + PostgreSQL. |
| **Global `SUPER_ADMIN` role present** | **High** | `src/types/role.ts`, `src/lib/billing/authorization.ts` | Both files include `SUPER_ADMIN` / `super-admin`, conflicting with approved Phase 5F policy (*"Do not create a global SUPER_ADMIN role"*). Note: `src/lib/billing/authorization.ts` also allows cross-org billing access for `SUPER_ADMIN`. |
| **Better Auth lacks Prisma adapter & DB session binding** | **High** | `src/lib/auth.ts` | Uses `betterAuth()` without `prismaAdapter(prisma, ...)`, and stores `role` / `organizationId` as `user.additionalFields` instead of resolving org-scoped `Membership` → `MembershipRole` → `Role` → `RolePermission`. |
| **Referer-based preview fallback in billing auth** | **High** | `src/lib/billing/authorization.ts` (lines 97–111) | Grants `ORGANIZATION_OWNER` on `org-101` when `referer` contains `/dashboard/owner`. Must **never** be replicated in financial APIs. |
| **In-memory mutable stores for existing v1 routes** | **High** | `src/server/modules/sales/store.ts`, `src/server/modules/audit/store.ts`, `src/lib/billing/store.ts` | Non-persistent, non-transactional, and not safe for concurrent FIFO consumption or multi-instance deployment. |
| **28+ API v1 routes are `501` stubs** | **Medium** | `src/app/api/v1/**/route.ts` | `finance`, `supplier-payments`, `suppliers`, `purchase-orders`, `goods-received-notes`, `inventory`, `stock-movements`, `stock-adjustments`, `transfers`, `approvals`, `products`, `warehouses`, etc. all return `501 Not implemented`. |
| **Placeholder server modules** | **Medium** | `src/server/modules/*`, `src/server/shared/*` | `finance`, `procurement`, `inventory`, `transfers`, `approvals`, `transactions`, `errors`, `logger` contain only `README.md` or 1-line placeholder comments. |
| **TypeScript strict error check** | **Informational** | `src/lib/auth.ts` | Merge commit `c6a8fe1` resolved the earlier syntax error in `src/lib/auth.ts` (must be re-verified with `tsc --noEmit`). |

---

## 4. Security & Architectural Recommendations Before Phase 5F-2

1. **Confirm Target Workspace:** Verify whether work should remain in `D:\StockPilot-360` on branch `feat/sales-finance-auditor`.
2. **Install Core Backend Dependencies:** Add `prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg`, `@types/pg`, `zod`, and `vitest` (plus PostgreSQL environment and `DATABASE_URL` configured outside source control).
3. **Wire Database Client & Auth Foundation:** Configure `prisma.config.ts`, `src/server/shared/database/prisma.ts`, Better Auth Prisma adapter, and database-backed `requireAuthenticatedSession()` + `requirePermission()` resolving org-scoped `Membership` → `MembershipRole` → `RolePermission` (no header spoofing, no global `SUPER_ADMIN`).
4. **Decide Upstream Schema Ownership:** Confirm whether `Supplier`, `PurchaseOrder`, `GoodsReceivedNote`, `SalesOrder`, `StockTransfer`, `StockAdjustment`, and `AuditLog` should be introduced in Phase 5F-2 (additive baseline migration) or in a prerequisite Phase 5E/procurement-inventory migration first.
5. **Preserve Existing Frontend & Billing:** Keep all dashboard/UI files untouched and do not replicate `requireBillingActor()`'s referer preview fallback in financial modules.
