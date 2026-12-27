import { createSuppliersRouteHandlers } from "@/server/modules/suppliers/suppliers.handlers";

const handlers = createSuppliersRouteHandlers();

export const GET = handlers.getSupplierById;
export const PATCH = handlers.patchSupplier;
export const DELETE = handlers.deleteSupplierById;
