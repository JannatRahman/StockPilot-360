import { createProcurementRouteHandlers } from "@/server/modules/procurement/procurement.handlers";

const handlers = createProcurementRouteHandlers();

export const GET = handlers.getPurchaseOrders;
export const POST = handlers.postPurchaseOrder;
export const PATCH = handlers.patchPurchaseOrderTransition;
