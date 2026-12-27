import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { FinanceServiceError } from "./errors";

export async function resolveOpenAccountingPeriod(
  tx: Prisma.TransactionClient,
  organizationId: string,
  businessDate: Date,
): Promise<{ id: string; code: string } | null> {
  const period = await tx.accountingPeriod.findFirst({
    where: {
      organizationId,
      startDate: { lte: businessDate },
      endDate: { gte: businessDate },
    },
    select: {
      id: true,
      code: true,
      status: true,
    },
  });

  if (!period) {
    return null;
  }

  if (period.status !== "OPEN") {
    throw new FinanceServiceError(
      422,
      "ACCOUNTING_PERIOD_CLOSED",
      `Accounting period ${period.code} is ${period.status}; backdated transactions are rejected.`,
    );
  }

  return { id: period.id, code: period.code };
}
