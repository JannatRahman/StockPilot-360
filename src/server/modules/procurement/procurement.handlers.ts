import { PERMISSIONS } from "../../../lib/permissions.ts";
import type { PaginatedResult } from "../../../types/api.ts";
import type { TenantContext } from "../../../types/auth.ts";
import type { PermissionKey } from "../../../types/permission.ts";
import type {
  GoodsReceivedNoteDto,
  PurchaseOrderDto,
  PurchaseOrderMutationResult,
  ReceiveGoodsResult,
} from "../../../types/procurement.ts";
import { authorizeRequest } from "../../middleware/authorize.ts";
import type { TenantResolutionInput } from "../../middleware/tenant-context.ts";
import {
  parseJsonBody,
  validateSearchParams,
} from "../../middleware/validate-request.ts";
import {
  apiSuccess,
  withErrorHandler,
} from "../../shared/errors/error-handler.ts";
import { BadRequestError } from "../../shared/errors/app-error.ts";
import { parsePaginationParams } from "../../shared/utils/pagination.ts";
import { resolveRequestIdempotencyKey } from "../inventory/inventory.schemas.ts";
import {
  createGoodsReceivedNoteSchema,
  createPurchaseOrderSchema,
  listGoodsReceivedNotesQuerySchema,
  listPurchaseOrdersQuerySchema,
  purchaseOrderTransitionSchema,
  updatePurchaseOrderSchema,
} from "./procurement.schemas.ts";
import {
  cancelPurchaseOrderForTenant,
  createPurchaseOrderForTenant,
  getGoodsReceivedNoteForTenant,
  getPurchaseOrderForTenant,
  listGoodsReceivedNotesForTenant,
  listPurchaseOrdersForTenant,
  receiveGoodsForTenant,
  submitPurchaseOrderForTenant,
  transitionPurchaseOrderForTenant,
  updatePurchaseOrderForTenant,
  type CreateGoodsReceivedNoteInput,
  type CreatePurchaseOrderInput,
  type GoodsReceivedNoteListQuery,
  type PurchaseOrderListQuery,
  type UpdatePurchaseOrderInput,
  type PurchaseOrderTransitionInput,
} from "./procurement.service.ts";

export interface ProcurementRouteDeps {
  authorize: (
    permission: PermissionKey,
    input: TenantResolutionInput,
  ) => Promise<TenantContext>;
  listPurchaseOrders: (
    tenant: TenantContext,
    query: PurchaseOrderListQuery,
  ) => Promise<PaginatedResult<PurchaseOrderDto>>;
  getPurchaseOrder: (
    tenant: TenantContext,
    purchaseOrderId: string,
  ) => Promise<PurchaseOrderDto>;
  createPurchaseOrder: (
    tenant: TenantContext,
    input: CreatePurchaseOrderInput,
  ) => Promise<PurchaseOrderMutationResult>;
  updatePurchaseOrder: (
    tenant: TenantContext,
    purchaseOrderId: string,
    input: UpdatePurchaseOrderInput,
  ) => Promise<PurchaseOrderDto>;
  submitPurchaseOrder: (
    tenant: TenantContext,
    purchaseOrderId: string,
  ) => Promise<PurchaseOrderDto>;
  cancelPurchaseOrder: (
    tenant: TenantContext,
    purchaseOrderId: string,
  ) => Promise<PurchaseOrderDto>;
  transitionPurchaseOrder: (
    tenant: TenantContext,
    purchaseOrderId: string,
    input: PurchaseOrderTransitionInput,
  ) => Promise<PurchaseOrderDto>;
  listGoodsReceivedNotes: (
    tenant: TenantContext,
    query: GoodsReceivedNoteListQuery,
  ) => Promise<PaginatedResult<GoodsReceivedNoteDto>>;
  getGoodsReceivedNote: (
    tenant: TenantContext,
    grnId: string,
  ) => Promise<GoodsReceivedNoteDto>;
  receiveGoods: (
    tenant: TenantContext,
    input: CreateGoodsReceivedNoteInput,
  ) => Promise<ReceiveGoodsResult>;
}

const defaultDeps: ProcurementRouteDeps = {
  authorize: authorizeRequest,
  listPurchaseOrders: listPurchaseOrdersForTenant,
  getPurchaseOrder: getPurchaseOrderForTenant,
  createPurchaseOrder: createPurchaseOrderForTenant,
  updatePurchaseOrder: updatePurchaseOrderForTenant,
  submitPurchaseOrder: submitPurchaseOrderForTenant,
  cancelPurchaseOrder: cancelPurchaseOrderForTenant,
  transitionPurchaseOrder: transitionPurchaseOrderForTenant,
  listGoodsReceivedNotes: listGoodsReceivedNotesForTenant,
  getGoodsReceivedNote: getGoodsReceivedNoteForTenant,
  receiveGoods: receiveGoodsForTenant,
};

export function createProcurementRouteHandlers(
  deps: ProcurementRouteDeps = defaultDeps,
) {
  const getPurchaseOrders = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.PROCUREMENT_READ, {
      request,
    });
    const pagination = parsePaginationParams(request);
    const query = validateSearchParams(request, listPurchaseOrdersQuerySchema);

    const result = await deps.listPurchaseOrders(tenant, {
      ...pagination,
      ...query,
    });
    return apiSuccess(result.items, { meta: result.meta });
  });

  const postPurchaseOrder = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.PROCUREMENT_WRITE, {
      request,
    });
    const body = await parseJsonBody(request, createPurchaseOrderSchema);
    const idempotencyKey = resolveRequestIdempotencyKey(
      request,
      body.idempotencyKey,
    );

    const result = await deps.createPurchaseOrder(tenant, {
      ...body,
      idempotencyKey,
    });
    return apiSuccess(result, { status: result.replayed ? 200 : 201 });
  });

  const getPurchaseOrderById = withErrorHandler(
    async (
      request: Request,
      context: { params: Promise<{ purchaseOrderId: string }> },
    ) => {
      const { purchaseOrderId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.PROCUREMENT_READ, {
        request,
      });
      const result = await deps.getPurchaseOrder(tenant, purchaseOrderId);
      return apiSuccess(result);
    },
  );

  const patchPurchaseOrder = withErrorHandler(
    async (
      request: Request,
      context: { params: Promise<{ purchaseOrderId: string }> },
    ) => {
      const { purchaseOrderId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.PROCUREMENT_WRITE, {
        request,
      });
      const body = await parseJsonBody(request, updatePurchaseOrderSchema);
      const result = await deps.updatePurchaseOrder(
        tenant,
        purchaseOrderId,
        body,
      );
      return apiSuccess(result);
    },
  );

  const postSubmitPurchaseOrder = withErrorHandler(
    async (
      request: Request,
      context: { params: Promise<{ purchaseOrderId: string }> },
    ) => {
      const { purchaseOrderId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.PROCUREMENT_WRITE, {
        request,
      });
      const result = await deps.submitPurchaseOrder(tenant, purchaseOrderId);
      return apiSuccess(result);
    },
  );

  const postCancelPurchaseOrder = withErrorHandler(
    async (
      request: Request,
      context: { params: Promise<{ purchaseOrderId: string }> },
    ) => {
      const { purchaseOrderId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.PROCUREMENT_WRITE, {
        request,
      });
      const result = await deps.cancelPurchaseOrder(tenant, purchaseOrderId);
      return apiSuccess(result);
    },
  );

  const patchPurchaseOrderTransition = withErrorHandler(async (request: Request) => {
    const body = await parseJsonBody(request, purchaseOrderTransitionSchema);
    if (body.action === "REJECT" && !body.reason?.trim()) {
      throw new BadRequestError("A reason is required when rejecting a purchase order.");
    }
    const tenant = await deps.authorize(
      body.action === "APPROVE" || body.action === "REJECT"
        ? "PURCHASE_ORDER_APPROVE"
        : PERMISSIONS.PROCUREMENT_WRITE,
      { request },
    );
    const result = await deps.transitionPurchaseOrder(
      tenant,
      body.purchaseOrderId,
      { action: body.action, reason: body.reason },
    );
    return Response.json({ purchaseOrder: result });
  });

  const getGoodsReceivedNotes = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.PROCUREMENT_READ, {
      request,
    });
    const pagination = parsePaginationParams(request);
    const query = validateSearchParams(
      request,
      listGoodsReceivedNotesQuerySchema,
    );

    const result = await deps.listGoodsReceivedNotes(tenant, {
      ...pagination,
      ...query,
    });
    return apiSuccess(result.items, { meta: result.meta });
  });

  const postGoodsReceivedNote = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(PERMISSIONS.PROCUREMENT_RECEIVE, {
      request,
    });
    const body = await parseJsonBody(request, createGoodsReceivedNoteSchema);
    const idempotencyKey = resolveRequestIdempotencyKey(
      request,
      body.idempotencyKey,
    );

    const result = await deps.receiveGoods(tenant, {
      ...body,
      idempotencyKey,
    });
    return apiSuccess(result, { status: result.replayed ? 200 : 201 });
  });

  const getGoodsReceivedNoteById = withErrorHandler(
    async (
      request: Request,
      context: { params: Promise<{ grnId: string }> },
    ) => {
      const { grnId } = await context.params;
      const tenant = await deps.authorize(PERMISSIONS.PROCUREMENT_READ, {
        request,
      });
      const result = await deps.getGoodsReceivedNote(tenant, grnId);
      return apiSuccess(result);
    },
  );

  return {
    getPurchaseOrders,
    postPurchaseOrder,
    getPurchaseOrderById,
    patchPurchaseOrder,
    postSubmitPurchaseOrder,
    postCancelPurchaseOrder,
    patchPurchaseOrderTransition,
    getGoodsReceivedNotes,
    postGoodsReceivedNote,
    getGoodsReceivedNoteById,
  };
}
