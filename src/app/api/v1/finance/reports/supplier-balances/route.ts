import { getSupplierOutstandingBalancesReport } from "@/server/modules/finance/financial-reports.service";
import { handleFinancialReportGet } from "@/server/modules/finance/report-route-helper";
import { getPrisma } from "@/server/shared/database/prisma";

export async function GET(request: Request) {
  return handleFinancialReportGet(request, (actor, options) =>
    getSupplierOutstandingBalancesReport(getPrisma(), actor, options),
  );
}
