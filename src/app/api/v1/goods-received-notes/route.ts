import { createProcurementRouteHandlers } from "@/server/modules/procurement/procurement.handlers";

const handlers = createProcurementRouteHandlers();

export const GET = handlers.getGoodsReceivedNotes;
export const POST = handlers.postGoodsReceivedNote;
