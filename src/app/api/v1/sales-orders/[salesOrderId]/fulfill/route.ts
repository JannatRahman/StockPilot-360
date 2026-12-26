import { createSalesRouteHandlers } from "@/server/modules/sales/sales.handlers";

export const POST = createSalesRouteHandlers().postFulfillSalesOrder;
