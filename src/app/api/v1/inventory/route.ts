import { createInventoryRouteHandlers } from "@/server/modules/inventory/inventory.handlers";

const handlers = createInventoryRouteHandlers();

export const GET = handlers.getInventory;
