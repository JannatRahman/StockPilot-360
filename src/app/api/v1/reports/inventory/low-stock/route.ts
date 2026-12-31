import { authorizeRequest } from "@/server/middleware/authorize";
import { createLowStockHandlers } from "@/server/modules/inventory/low-stock.handlers";
import { getLowStock } from "@/server/modules/inventory/low-stock.service";

export const GET = createLowStockHandlers({
  authorize: authorizeRequest,
  list: getLowStock,
}).getLowStockItems;
