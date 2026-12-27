import { createCustomersRouteHandlers } from "@/server/modules/customers/customers.handlers";

const handlers = createCustomersRouteHandlers();

export const GET = handlers.getCustomers;
export const POST = handlers.postCustomer;
