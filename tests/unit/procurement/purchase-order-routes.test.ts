import { describe, expect, it, vi } from "vitest";
import type { TenantContext } from "@/types/auth";
import {
  createProcurementRouteHandlers,
  type ProcurementRouteDeps,
} from "@/server/modules/procurement/procurement.handlers";
import type { PurchaseOrderTransitionInput } from "@/server/modules/procurement/procurement.service";
import { ForbiddenError } from "@/server/shared/errors/app-error";

const tenant = {
  user: { id: "user-1" },
  organization: { id: "org-1" },
  permissions: new Set(["PROCUREMENT_WRITE", "PURCHASE_ORDER_APPROVE"]),
} as unknown as TenantContext;

function setup() {
  const authorize = vi.fn(async (_permission: string, _input: unknown) => tenant);
  const transitionPurchaseOrder = vi.fn(async (_tenant: TenantContext, _id: string, input: PurchaseOrderTransitionInput) => ({
    id: "po-1",
    organizationId: "org-1",
    orderNumber: "PO-1",
    status: input.action === "SUBMIT_FOR_APPROVAL" ? "SUBMITTED" : input.action === "APPROVE" ? "APPROVED" : input.action === "SEND_TO_SUPPLIER" ? "SENT_TO_SUPPLIER" : input.action === "CANCEL" ? "CANCELLED" : "DRAFT",
  }));
  const deps = {
    authorize,
    listPurchaseOrders: vi.fn(),
    getPurchaseOrder: vi.fn(),
    createPurchaseOrder: vi.fn(),
    updatePurchaseOrder: vi.fn(),
    submitPurchaseOrder: vi.fn(),
    cancelPurchaseOrder: vi.fn(),
    transitionPurchaseOrder,
    listGoodsReceivedNotes: vi.fn(),
    getGoodsReceivedNote: vi.fn(),
    receiveGoods: vi.fn(),
  } as unknown as ProcurementRouteDeps;
  return { handlers: createProcurementRouteHandlers(deps), authorize, transitionPurchaseOrder };
}

function request(body: unknown) {
  return new Request("https://app.test/api/v1/purchase-orders", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("purchase-order transition route", () => {
  it("routes all five lifecycle actions through the Procurement service", async () => {
    const { handlers, authorize, transitionPurchaseOrder } = setup();
    const actions = [
      ["SUBMIT_FOR_APPROVAL", "procurement:write"],
      ["APPROVE", "PURCHASE_ORDER_APPROVE"],
      ["REJECT", "PURCHASE_ORDER_APPROVE"],
      ["SEND_TO_SUPPLIER", "procurement:write"],
      ["CANCEL", "procurement:write"],
    ] as const;
    for (const [action, permission] of actions) {
      const response = await handlers.patchPurchaseOrderTransition(request({
        organizationId: "forged-org",
        purchaseOrderId: "po-1",
        action,
        ...(action === "REJECT" ? { reason: "Supplier terms incomplete" } : {}),
      }));
      expect(response.status).toBe(200);
      expect(authorize).toHaveBeenLastCalledWith(permission, { request: expect.any(Request) });
      expect(transitionPurchaseOrder).toHaveBeenLastCalledWith(
        tenant,
        "po-1",
        { action, ...(action === "REJECT" ? { reason: "Supplier terms incomplete" } : {}) },
      );
    }
    expect(transitionPurchaseOrder).toHaveBeenCalledTimes(5);
  });

  it("rejects a missing rejection reason and malformed actions before authorization", async () => {
    const { handlers, authorize, transitionPurchaseOrder } = setup();
    const missingReason = await handlers.patchPurchaseOrderTransition(request({
      purchaseOrderId: "po-1", action: "REJECT",
    }));
    expect(missingReason.status).toBe(400);
    const invalidAction = await handlers.patchPurchaseOrderTransition(request({
      purchaseOrderId: "po-1", action: "FORCE_APPROVE",
    }));
    expect(invalidAction.status).toBe(400);
    expect(authorize).not.toHaveBeenCalled();
    expect(transitionPurchaseOrder).not.toHaveBeenCalled();
  });

  it("propagates database-derived authorization denial without calling the service", async () => {
    const { handlers, authorize, transitionPurchaseOrder } = setup();
    authorize.mockRejectedValueOnce(new ForbiddenError("Missing required permission."));
    const response = await handlers.patchPurchaseOrderTransition(request({
      purchaseOrderId: "po-1", action: "APPROVE",
    }));
    expect(response.status).toBe(403);
    expect(transitionPurchaseOrder).not.toHaveBeenCalled();
  });
});
