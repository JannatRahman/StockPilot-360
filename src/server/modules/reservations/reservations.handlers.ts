import { PERMISSIONS } from "../../../lib/permissions.ts";
import type { PaginatedResult } from "../../../types/api.ts";
import type { TenantContext } from "../../../types/auth.ts";
import type {
  ReservationDto,
  ReservationLifecycleResult,
} from "../../../types/inventory.ts";
import type { PermissionKey } from "../../../types/permission.ts";
import { authorizeRequest } from "../../middleware/authorize.ts";
import type { TenantResolutionInput } from "../../middleware/tenant-context.ts";
import {
  parseJsonBody,
  validateSearchParams,
} from "../../middleware/validate-request.ts";
import { ValidationError } from "../../shared/errors/app-error.ts";
import {
  apiSuccess,
  withErrorHandler,
} from "../../shared/errors/error-handler.ts";
import { parsePaginationParams } from "../../shared/utils/pagination.ts";
import { resolveRequestIdempotencyKey } from "../inventory/inventory.schemas.ts";
import {
  createReservationSchema,
  listReservationsQuerySchema,
  reservationActionSchema,
} from "./reservations.schemas.ts";
import {
  consumeReservationForTenant,
  createReservationForTenant,
  getReservationForTenant,
  listReservationsForTenant,
  releaseReservationForTenant,
  type CreateReservationInput,
  type ReservationActionInput,
  type ReservationListQuery,
} from "./reservations.service.ts";

export interface ReservationsRouteDeps {
  authorize: (
    permission: PermissionKey,
    input: TenantResolutionInput,
  ) => Promise<TenantContext>;
  listReservations: (
    tenant: TenantContext,
    query: ReservationListQuery,
  ) => Promise<PaginatedResult<ReservationDto>>;
  getReservation: (
    tenant: TenantContext,
    reservationId: string,
  ) => Promise<ReservationDto>;
  createReservation: (
    tenant: TenantContext,
    input: CreateReservationInput,
  ) => Promise<ReservationLifecycleResult>;
  releaseReservation: (
    tenant: TenantContext,
    reservationId: string,
    input: ReservationActionInput,
  ) => Promise<ReservationLifecycleResult>;
  consumeReservation: (
    tenant: TenantContext,
    reservationId: string,
    input: ReservationActionInput,
  ) => Promise<ReservationLifecycleResult>;
}

const defaultDeps: ReservationsRouteDeps = {
  authorize: authorizeRequest,
  listReservations: listReservationsForTenant,
  getReservation: getReservationForTenant,
  createReservation: createReservationForTenant,
  releaseReservation: releaseReservationForTenant,
  consumeReservation: consumeReservationForTenant,
};

async function parseOptionalActionBody(request: Request): Promise<{
  idempotencyKey?: string;
}> {
  const raw = await request.text();
  if (!raw.trim()) {
    return {};
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ValidationError("Malformed JSON request body.", [
      {
        field: "body",
        message: "Request body must be valid JSON.",
        code: "INVALID_JSON",
      },
    ]);
  }

  const outcome = reservationActionSchema.parse(parsed);
  if (!outcome.ok) {
    throw new ValidationError("Request body validation failed.", outcome.issues);
  }
  return outcome.value;
}

export function createReservationsRouteHandlers(
  deps: ReservationsRouteDeps = defaultDeps,
) {
  const getReservations = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.INVENTORY_READ, {
      request,
    });
    const pagination = parsePaginationParams(request);
    const query = validateSearchParams(request, listReservationsQuerySchema);

    const result = await deps.listReservations(tenant, {
      ...pagination,
      ...query,
    });

    return apiSuccess(result.items, { meta: result.meta });
  });

  const postReservation = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.INVENTORY_ADJUST, {
      request,
    });
    const body = await parseJsonBody(request, createReservationSchema);
    const idempotencyKey = resolveRequestIdempotencyKey(
      request,
      body.idempotencyKey,
    );

    const result = await deps.createReservation(tenant, {
      productId: body.productId,
      warehouseId: body.warehouseId,
      quantity: body.quantity,
      reference: body.reference,
      note: body.note,
      idempotencyKey,
    });

    return apiSuccess(result, { status: result.replayed ? 200 : 201 });
  });

  const getReservationById = withErrorHandler(
    async (
      request: Request,
      context: { params: Promise<{ reservationId: string }> },
    ) => {
      const { reservationId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.INVENTORY_READ, {
        request,
      });
      const result = await deps.getReservation(tenant, reservationId);
      return apiSuccess(result);
    },
  );

  const postReleaseReservation = withErrorHandler(
    async (
      request: Request,
      context: { params: Promise<{ reservationId: string }> },
    ) => {
      const { reservationId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.INVENTORY_ADJUST, {
        request,
      });
      const body = await parseOptionalActionBody(request);
      const idempotencyKey = resolveRequestIdempotencyKey(
        request,
        body.idempotencyKey,
      );

      const result = await deps.releaseReservation(tenant, reservationId, {
        idempotencyKey,
      });

      return apiSuccess(result, { status: 200 });
    },
  );

  const postConsumeReservation = withErrorHandler(
    async (
      request: Request,
      context: { params: Promise<{ reservationId: string }> },
    ) => {
      const { reservationId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.INVENTORY_ADJUST, {
        request,
      });
      const body = await parseOptionalActionBody(request);
      const idempotencyKey = resolveRequestIdempotencyKey(
        request,
        body.idempotencyKey,
      );

      const result = await deps.consumeReservation(tenant, reservationId, {
        idempotencyKey,
      });

      return apiSuccess(result, { status: 200 });
    },
  );

  return {
    getReservations,
    postReservation,
    getReservationById,
    postReleaseReservation,
    postConsumeReservation,
  };
}
