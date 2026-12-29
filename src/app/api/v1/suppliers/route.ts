import { createSuppliersRouteHandlers } from "@/server/modules/suppliers/suppliers.handlers";

const handlers = createSuppliersRouteHandlers();

export const GET = handlers.getSuppliers;
export const POST = handlers.postSupplier;
