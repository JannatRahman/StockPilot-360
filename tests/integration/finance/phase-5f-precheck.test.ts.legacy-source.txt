import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import {
  assertFinancePermission,
  FinanceAuthError,
  resolveFinanceActor,
} from "@/server/modules/finance/auth";
import { calculateInvoiceAdjustmentImpact } from "@/server/modules/finance/credit-policy";
import {
  ISO_4217_CURRENCIES,
  seedCurrencies,
} from "../../../prisma/seeds/currencies.seed";
import {
  FINANCE_PERMISSION_KEYS,
  ORGANIZATION_PERMISSION_KEYS,
  PURCHASE_ORDER_PERMISSION_KEYS,
  seedPermissions,
} from "../../../prisma/seeds/permissions.seed";
import { seedOrganizationRoles } from "../../../prisma/seeds/roles.seed";

function loadTestDbUrl(): string {
  const raw = fs.readFileSync("D:/StockPilot-360/.env", "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*TEST_DATABASE_URL\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let val = m[1].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    const parsed = new URL(val);
    if (parsed.pathname !== "/stockpilot_360_test") {
      throw new Error(`SAFETY ABORT: Expected stockpilot_360_test, got ${parsed.pathname}`);
    }
    return val;
  }
  throw new Error("TEST_DATABASE_URL not configured in .env");
}

describe("Phase 5F pre-implementation PostgreSQL integration tests (stockpilot_360_test)", () => {
  let prisma: PrismaClient;
  const suffix = `pre5f3-${Date.now()}`;
  const orgAId = `org-a-${suffix}`;
  const orgBId = `org-b-${suffix}`;
  const userOwnerId = `u-owner-${suffix}`;
  const userAuditorId = `u-aud-${suffix}`;
  const userFinanceId = `u-fin-${suffix}`;
  const userSuspendedId = `u-susp-${suffix}`;
  const supplierId = `sup-${suffix}`;
  const invoiceId = `inv-${suffix}`;

  beforeAll(async () => {
    const adapter = new PrismaPg({ connectionString: loadTestDbUrl() });
    prisma = new PrismaClient({ adapter });
  });

  afterAll(async () => {
    // Clean up test fixtures strictly scoped to our unique suffix (never touch unrelated data)
    await prisma.supplierInvoice.deleteMany({ where: { id: invoiceId } }).catch(() => {});
    await prisma.supplier.deleteMany({ where: { id: supplierId } }).catch(() => {});
    await prisma.organization.deleteMany({
      where: { id: { in: [orgAId, orgBId] } },
    }).catch(() => {});
    await prisma.user.deleteMany({
      where: {
        id: {
          in: [userOwnerId, userAuditorId, userFinanceId, userSuspendedId],
        },
      },
    }).catch(() => {});
    await prisma.$disconnect();
  });

  it("seeds ISO 4217 currencies and organization permissions idempotently", async () => {
    const c1 = await seedCurrencies(prisma);
    const c2 = await seedCurrencies(prisma);
    expect(c1).toBe(ISO_4217_CURRENCIES.length);
    expect(c2).toBe(ISO_4217_CURRENCIES.length);

    const dbCurrencies = await prisma.currency.count({
      where: { code: { in: ISO_4217_CURRENCIES.map((c) => c.code) } },
    });
    expect(dbCurrencies).toBe(ISO_4217_CURRENCIES.length);

    const p1 = await seedPermissions(prisma);
    const p2 = await seedPermissions(prisma);
    expect(p1).toBe(ORGANIZATION_PERMISSION_KEYS.length);
    expect(p2).toBe(ORGANIZATION_PERMISSION_KEYS.length);

    const dbPerms = await prisma.permission.count({
      where: { key: { in: [...FINANCE_PERMISSION_KEYS] } },
    });
    expect(dbPerms).toBe(17);
    const dbPoPerms = await prisma.permission.count({
      where: { key: { in: [...PURCHASE_ORDER_PERMISSION_KEYS] } },
    });
    expect(dbPoPerms).toBe(2);
  });

  it("seeds org-scoped roles idempotently and verifies strict FinanceActor RBAC + tenant isolation", async () => {
    await prisma.organization.createMany({
      data: [
        { id: orgAId, name: "Test Org A", slug: `test-org-a-${suffix}`, baseCurrencyCode: "BDT", timezone: "Asia/Dhaka" },
        { id: orgBId, name: "Test Org B", slug: `test-org-b-${suffix}`, baseCurrencyCode: "USD", timezone: "UTC" },
      ],
    });
    await prisma.user.createMany({
      data: [
        { id: userOwnerId, email: `owner-${suffix}@example.com`, name: "Owner A" },
        { id: userAuditorId, email: `aud-${suffix}@example.com`, name: "Auditor A" },
        { id: userFinanceId, email: `fin-${suffix}@example.com`, name: "Finance A" },
        { id: userSuspendedId, email: `susp-${suffix}@example.com`, name: "Suspended A" },
      ],
    });

    // Idempotent twice
    await seedOrganizationRoles(prisma, orgAId);
    await seedOrganizationRoles(prisma, orgAId);
    await seedOrganizationRoles(prisma, orgBId);

    const superAdminRole = await prisma.role.findFirst({
      where: { organizationId: orgAId, key: "SUPER_ADMIN" },
    });
    expect(superAdminRole).toBeNull();

    const ownerRole = await prisma.role.findUniqueOrThrow({
      where: { organizationId_key: { organizationId: orgAId, key: "OWNER" } },
    });
    const auditorRole = await prisma.role.findUniqueOrThrow({
      where: { organizationId_key: { organizationId: orgAId, key: "AUDITOR" } },
    });
    const finRole = await prisma.role.findUniqueOrThrow({
      where: { organizationId_key: { organizationId: orgAId, key: "FINANCE_OFFICER" } },
    });

    const mOwner = await prisma.membership.create({
      data: { organizationId: orgAId, userId: userOwnerId, status: "ACTIVE" },
    });
    const mAud = await prisma.membership.create({
      data: { organizationId: orgAId, userId: userAuditorId, status: "ACTIVE" },
    });
    const mFin = await prisma.membership.create({
      data: { organizationId: orgAId, userId: userFinanceId, status: "ACTIVE" },
    });
    await prisma.membership.create({
      data: { organizationId: orgAId, userId: userSuspendedId, status: "SUSPENDED" },
    });
    await prisma.membershipRole.createMany({
      data: [
        { membershipId: mOwner.id, roleId: ownerRole.id },
        { membershipId: mAud.id, roleId: auditorRole.id },
        { membershipId: mFin.id, roleId: finRole.id },
      ],
    });

    // 1. Unauthenticated session -> 401
    await expect(
      resolveFinanceActor(new Headers({ "x-user-role": "OWNER" }), orgAId, {
        prisma,
        getSessionUser: async () => null,
      }),
    ).rejects.toMatchObject({ status: 401, code: "UNAUTHORIZED" });

    // 2. Spoofed headers + cross-tenant access (Owner A requesting Org B) -> 403
    await expect(
      resolveFinanceActor(
        new Headers({ "x-organization-id": orgBId, "x-user-role": "OWNER" }),
        orgBId,
        {
          prisma,
          getSessionUser: async () => ({
            id: userOwnerId,
            email: `owner-${suffix}@example.com`,
            name: "Owner A",
          }),
        },
      ),
    ).rejects.toMatchObject({ status: 403, code: "MEMBERSHIP_REQUIRED" });

    // 3. Suspended membership -> 403
    await expect(
      resolveFinanceActor(new Headers(), orgAId, {
        prisma,
        getSessionUser: async () => ({
          id: userSuspendedId,
          email: `susp-${suffix}@example.com`,
          name: "Suspended A",
        }),
      }),
    ).rejects.toMatchObject({ status: 403, code: "MEMBERSHIP_REQUIRED" });

    // 4. Verified OWNER gets all organization permissions (17 finance + 2 purchase-order)
    const ownerActor = await resolveFinanceActor(new Headers(), orgAId, {
      prisma,
      getSessionUser: async () => ({
        id: userOwnerId,
        email: `owner-${suffix}@example.com`,
        name: "Owner A",
      }),
    });
    expect(ownerActor.permissions.size).toBe(ORGANIZATION_PERMISSION_KEYS.length);
    expect(ownerActor.isReadOnly).toBe(false);
    expect(() =>
      assertFinancePermission(ownerActor, "SUPPLIER_PAYMENT_REVERSE", {
        isMutation: true,
      }),
    ).not.toThrow();

    // 5. Verified AUDITOR is strictly read-only
    const auditorActor = await resolveFinanceActor(new Headers(), orgAId, {
      prisma,
      getSessionUser: async () => ({
        id: userAuditorId,
        email: `aud-${suffix}@example.com`,
        name: "Auditor A",
      }),
    });
    expect(auditorActor.isReadOnly).toBe(true);
    expect(() =>
      assertFinancePermission(auditorActor, "FINANCE_REPORT_READ"),
    ).not.toThrow();
    expect(() =>
      assertFinancePermission(auditorActor, "SUPPLIER_INVOICE_WRITE", {
        isMutation: true,
      }),
    ).toThrowError(FinanceAuthError);

    // 6. FINANCE_OFFICER has 0 implicit wildcard permissions until assigned
    const finActor = await resolveFinanceActor(new Headers(), orgAId, {
      prisma,
      getSessionUser: async () => ({
        id: userFinanceId,
        email: `fin-${suffix}@example.com`,
        name: "Finance A",
      }),
    });
    expect(finActor.permissions.size).toBe(0);
    expect(() =>
      assertFinancePermission(finActor, "SUPPLIER_INVOICE_APPROVE", {
        isMutation: true,
      }),
    ).toThrowError(FinanceAuthError);
  });

  it("enforces non-negative outstandingAmount on CREDIT_NOTE over-credit in PostgreSQL", async () => {
    await prisma.supplier.create({
      data: {
        id: supplierId,
        organizationId: orgAId,
        code: `SUP-${suffix}`,
        name: "Credit Test Supplier",
      },
    });
    await prisma.supplierInvoice.create({
      data: {
        id: invoiceId,
        organizationId: orgAId,
        supplierId,
        invoiceNumber: "INV-CN-001",
        normalizedInvoiceNumber: "INVCN001",
        currencyCode: "BDT",
        invoiceDate: new Date("2026-12-10"),
        dueDate: new Date("2027-01-10"),
        status: "DRAFT",
        subtotal: "500.2500",
        totalAmount: "500.2500",
        baseTotalAmount: "500.2500",
        outstandingAmount: "500.2500",
        createdByUserId: userOwnerId,
      },
    });

    // Apply over-credit policy safely (caps invoice at 0.0000, surplus 150.5000)
    const impact = calculateInvoiceAdjustmentImpact({
      adjustmentType: "CREDIT_NOTE",
      amount: "650.7500",
      currentOutstanding: "500.2500",
      currentDebitAdjustmentTotal: "0.0000",
      currentCreditAdjustmentTotal: "0.0000",
      overCreditPolicy: "CAP_AND_CREATE_CREDIT",
    });

    const updated = await prisma.supplierInvoice.update({
      where: { id: invoiceId },
      data: {
        creditAdjustmentTotal: impact.newCreditAdjustmentTotal,
        outstandingAmount: impact.newOutstandingAmount,
      },
    });
    expect(updated.outstandingAmount.toString()).toBe("0");
    expect(impact.excessSupplierCredit).toBe("150.5000");

    // Verify DB CHECK constraint rejects negative outstandingAmount
    await expect(
      prisma.supplierInvoice.update({
        where: { id: invoiceId },
        data: { outstandingAmount: "-1.0000" },
      }),
    ).rejects.toThrow();
  });
});
