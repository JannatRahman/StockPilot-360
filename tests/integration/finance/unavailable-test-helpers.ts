import { expect } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { VerifiedFinanceActor } from "@/server/modules/finance/auth";

export function financeActor(permissions: string[]): VerifiedFinanceActor {
  return {
    userId: "test-user",
    email: "test@example.invalid",
    name: "Test User",
    organizationId: "test-org",
    membershipId: "test-membership",
    roleKeys: ["OWNER"],
    permissions: new Set(permissions),
    isReadOnly: false,
  };
}

export function noWritePrismaProbe(): { prisma: PrismaClient; writes: () => number } {
  let writeCount = 0;
  const recordWrite = () => { writeCount += 1; };
  const prisma = { $transaction: recordWrite, $executeRaw: recordWrite } as unknown as PrismaClient;
  return { prisma, writes: () => writeCount };
}

export async function expectUnavailable(operation: Promise<unknown>, writes: () => number): Promise<void> {
  await expect(operation).rejects.toMatchObject({ status: 503, code: "SERVICE_UNAVAILABLE" });
  expect(writes()).toBe(0);
}
