import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { assertFinancePermission, type VerifiedFinanceActor } from "@/server/modules/finance/auth";
import { FinanceServiceError } from "@/server/modules/finance/errors";

export type PurchaseOrderTransitionAction =
  | "SUBMIT_FOR_APPROVAL"
  | "APPROVE"
  | "REJECT"
  | "SEND_TO_SUPPLIER"
  | "CANCEL";

const WRITE_ACTIONS = new Set<PurchaseOrderTransitionAction>([
  "SUBMIT_FOR_APPROVAL",
  "SEND_TO_SUPPLIER",
  "CANCEL",
]);

/**
 * Persists a single organization-scoped PO transition and its audit event.
 * The PO row lock serializes competing actions so the second request validates
 * against the first request's committed status.
 */
export async function transitionPurchaseOrder(
  prisma: PrismaClient,
  actor: VerifiedFinanceActor,
  purchaseOrderId: string,
  input: { action: PurchaseOrderTransitionAction; reason?: string | null },
) {
  assertFinancePermission(
    actor,
    WRITE_ACTIONS.has(input.action) ? "PURCHASE_ORDER_WRITE" : "PURCHASE_ORDER_APPROVE",
    { isMutation: true },
  );

  const reason = input.reason?.trim() || null;
  if (input.action === "REJECT" && !reason) {
    throw new FinanceServiceError(
      400,
      "REJECTION_REASON_REQUIRED",
      "A reason is required when rejecting a purchase order.",
    );
  }

  return prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "PurchaseOrder"
      WHERE "organizationId" = ${actor.organizationId}
        AND "id" = ${purchaseOrderId}
      FOR UPDATE
    `;
    if (lockedRows.length === 0) {
      throw new FinanceServiceError(404, "PURCHASE_ORDER_NOT_FOUND", "Purchase order not found.");
    }

    const purchaseOrder = await tx.purchaseOrder.findUnique({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: purchaseOrderId,
        },
      },
    });
    if (!purchaseOrder) {
      throw new FinanceServiceError(404, "PURCHASE_ORDER_NOT_FOUND", "Purchase order not found.");
    }

    let nextStatus: typeof purchaseOrder.status;
    let auditAction: string;
    let updateData: Prisma.PurchaseOrderUpdateInput;

    switch (input.action) {
      case "SUBMIT_FOR_APPROVAL":
        if (purchaseOrder.status !== "DRAFT") {
          throw invalidTransition(input.action, purchaseOrder.status);
        }
        nextStatus = "SUBMITTED";
        auditAction = "SUBMIT_PURCHASE_ORDER_FOR_APPROVAL";
        updateData = { status: nextStatus, approvedByUserId: null, approvedAt: null };
        break;
      case "APPROVE":
        if (purchaseOrder.status !== "SUBMITTED") {
          throw invalidTransition(input.action, purchaseOrder.status);
        }
        nextStatus = "APPROVED";
        auditAction = "APPROVE_PURCHASE_ORDER";
        updateData = {
          status: nextStatus,
          approvedByUserId: actor.userId,
          approvedAt: new Date(),
        };
        break;
      case "REJECT":
        if (purchaseOrder.status !== "SUBMITTED") {
          throw invalidTransition(input.action, purchaseOrder.status);
        }
        nextStatus = "DRAFT";
        auditAction = "REJECT_PURCHASE_ORDER";
        updateData = { status: nextStatus, approvedByUserId: null, approvedAt: null };
        break;
      case "SEND_TO_SUPPLIER":
        if (purchaseOrder.status !== "APPROVED") {
          throw invalidTransition(input.action, purchaseOrder.status);
        }
        nextStatus = "SENT_TO_SUPPLIER";
        auditAction = "SEND_PURCHASE_ORDER_TO_SUPPLIER";
        updateData = { status: nextStatus };
        break;
      case "CANCEL":
        if (purchaseOrder.status !== "DRAFT" && purchaseOrder.status !== "SUBMITTED") {
          throw invalidTransition(input.action, purchaseOrder.status);
        }
        nextStatus = "CANCELLED";
        auditAction = "CANCEL_PURCHASE_ORDER";
        updateData = { status: nextStatus, approvedByUserId: null, approvedAt: null };
        break;
      default:
        throw new FinanceServiceError(
          400,
          "INVALID_PURCHASE_ORDER_ACTION",
          "Unsupported purchase order transition action.",
        );
    }

    const updatedPurchaseOrder = await tx.purchaseOrder.update({
      where: {
        organizationId_id: {
          organizationId: actor.organizationId,
          id: purchaseOrder.id,
        },
      },
      data: updateData,
    });
    const auditLog = await tx.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        actorName: actor.name,
        actorRole: actor.roleKeys.join(",") || "MEMBER",
        action: auditAction,
        resourceType: "PurchaseOrder",
        resourceId: purchaseOrder.id,
        status: "SUCCESS",
        reason,
        metadata: {
          poNumber: purchaseOrder.poNumber,
          fromStatus: purchaseOrder.status,
          toStatus: nextStatus,
        },
      },
    });

    return { purchaseOrder: updatedPurchaseOrder, auditLog };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

function invalidTransition(action: PurchaseOrderTransitionAction, currentStatus: string) {
  return new FinanceServiceError(
    409,
    "INVALID_PURCHASE_ORDER_TRANSITION",
    `Cannot ${action.toLowerCase().replaceAll("_", " ")} a purchase order from ${currentStatus}.`,
  );
}
