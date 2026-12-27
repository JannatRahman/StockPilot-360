import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { FinanceServiceError } from "./errors";

export interface ResolvedFxRate {
  rate: string;
  rateDate: Date;
  carriedForward: boolean;
  source: "IDENTITY" | "PROVIDER" | "MANUAL_OVERRIDE";
}

export interface FxRateProvider {
  resolveRate(params: {
    organizationId: string;
    fromCurrencyCode: string;
    toCurrencyCode: string;
    asOfDate: Date;
    maxCarryForwardDays?: number;
  }): Promise<ResolvedFxRate>;
}

const DEFAULT_CARRY_FORWARD_DAYS = 7;

/**
 * PostgreSQL-backed FX resolver implementing approved policy:
 * - Same currency => 1.00000000 (IDENTITY)
 * - Priority on exact date: org MANUAL_OVERRIDE > org PROVIDER > global PROVIDER
 * - Allows carry-forward up to 7 calendar days prior, flagging carriedForward=true
 * - Fails closed with 422 FX_RATE_MISSING when no valid rate exists in the window
 */
export class PostgresFxRateProvider implements FxRateProvider {
  constructor(private readonly prisma: PrismaClient) {}

  async resolveRate(params: {
    organizationId: string;
    fromCurrencyCode: string;
    toCurrencyCode: string;
    asOfDate: Date;
    maxCarryForwardDays?: number;
  }): Promise<ResolvedFxRate> {
    const from = params.fromCurrencyCode.toUpperCase();
    const to = params.toCurrencyCode.toUpperCase();

    if (from === to) {
      return {
        rate: "1.00000000",
        rateDate: params.asOfDate,
        carriedForward: false,
        source: "IDENTITY",
      };
    }

    const carryDays = params.maxCarryForwardDays ?? DEFAULT_CARRY_FORWARD_DAYS;
    const minDate = new Date(params.asOfDate);
    minDate.setUTCDate(minDate.getUTCDate() - carryDays);

    const candidates = await this.prisma.exchangeRate.findMany({
      where: {
        fromCurrencyCode: from,
        toCurrencyCode: to,
        rateDate: {
          gte: minDate,
          lte: params.asOfDate,
        },
        OR: [{ organizationId: params.organizationId }, { organizationId: null }],
      },
      orderBy: [{ rateDate: "desc" }],
    });

    if (candidates.length === 0) {
      throw new FinanceServiceError(
        422,
        "FX_RATE_MISSING",
        `No valid exchange rate found for ${from}→${to} on or within ${carryDays} days before ${params.asOfDate.toISOString().slice(0, 10)}.`,
      );
    }

    // Group by latest date, then pick highest precedence (org override > org provider > global provider)
    const latestDateMs = candidates[0].rateDate.getTime();
    const latestDateRows = candidates.filter(
      (r) => r.rateDate.getTime() === latestDateMs,
    );

    const rank = (row: (typeof latestDateRows)[number]) => {
      if (row.organizationId && row.source === "MANUAL_OVERRIDE") return 3;
      if (row.organizationId && row.source === "PROVIDER") return 2;
      return 1;
    };
    latestDateRows.sort((a, b) => rank(b) - rank(a));
    const chosen = latestDateRows[0];

    const targetDay = params.asOfDate.toISOString().slice(0, 10);
    const chosenDay = chosen.rateDate.toISOString().slice(0, 10);

    return {
      rate: chosen.rate.toString(),
      rateDate: chosen.rateDate,
      carriedForward: chosenDay !== targetDay,
      source: chosen.source,
    };
  }
}
