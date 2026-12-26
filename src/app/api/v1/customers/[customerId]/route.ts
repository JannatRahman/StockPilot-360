import { createCustomersRouteHandlers } from "@/server/modules/customers/customers.handlers";

const handlers = createCustomersRouteHandlers();

export const GET = handlers.getCustomerById;
export const PATCH = handlers.patchCustomer;
export const DELETE = handlers.deleteCustomerById;
