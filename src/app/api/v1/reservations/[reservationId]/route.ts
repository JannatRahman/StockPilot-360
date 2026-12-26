import { createReservationsRouteHandlers } from "@/server/modules/reservations/reservations.handlers";

const handlers = createReservationsRouteHandlers();

export const GET = handlers.getReservationById;
