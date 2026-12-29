import { createInventoryReportHandlers } from "@/server/modules/reports/inventory-reports.handlers";

const handlers = createInventoryReportHandlers();

export const GET = handlers.getMovementSummary;
