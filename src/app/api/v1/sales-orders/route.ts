import { createSalesRouteHandlers } from "@/server/modules/sales/sales.handlers";

const handlers = createSalesRouteHandlers();

export const GET = handlers.getSalesOrders;
export const POST = handlers.postSalesOrder;
