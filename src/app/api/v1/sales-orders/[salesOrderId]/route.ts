import { createSalesRouteHandlers } from "@/server/modules/sales/sales.handlers";

const handlers = createSalesRouteHandlers();

export const GET = handlers.getSalesOrderById;
export const PATCH = handlers.patchSalesOrder;
