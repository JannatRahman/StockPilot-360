import { createProcurementRouteHandlers } from "@/server/modules/procurement/procurement.handlers";

const handlers = createProcurementRouteHandlers();

export const GET = handlers.getPurchaseOrderById;
export const PATCH = handlers.patchPurchaseOrder;
