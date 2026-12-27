import { createReservationsRouteHandlers } from "@/server/modules/reservations/reservations.handlers";

const handlers = createReservationsRouteHandlers();

export const GET = handlers.getReservations;
export const POST = handlers.postReservation;
