import { createTransfersRouteHandlers } from "@/server/modules/transfers/transfers.handlers";

const handlers = createTransfersRouteHandlers();

export const GET = handlers.getTransfers;
export const POST = handlers.postTransfer;
