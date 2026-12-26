import { createReservationsRouteHandlers } from "@/server/modules/reservations/reservations.handlers";

const handlers = createReservationsRouteHandlers();

export const POST = handlers.postReleaseReservation;
