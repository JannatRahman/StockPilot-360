import { createProcurementRouteHandlers } from "@/server/modules/procurement/procurement.handlers";

const handlers = createProcurementRouteHandlers();

export const POST = handlers.postCancelPurchaseOrder;
