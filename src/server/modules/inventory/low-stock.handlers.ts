import { PERMISSIONS } from "../../../lib/permissions.ts";
import type { TenantContext } from "../../../types/auth.ts";
import type { PermissionRequirement } from "../../../types/permission.ts";
import type { TenantResolutionInput } from "../../middleware/tenant-context.ts";
import { apiSuccess, withErrorHandler } from "../../shared/errors/error-handler.ts";
import type { LowStockItem } from "./low-stock.service.ts";

export interface LowStockHandlerDeps {
  authorize(
    requirement: PermissionRequirement,
    input: TenantResolutionInput,
  ): Promise<TenantContext>;
  list(organizationId: string): Promise<LowStockItem[]>;
}

export function createLowStockHandlers(
  deps: LowStockHandlerDeps,
) {
  const getLowStockItems = withErrorHandler(async (request: Request) => {
    const tenant = await deps.authorize(
      { allOf: [PERMISSIONS.REPORT_READ, PERMISSIONS.INVENTORY_READ] },
      { request },
    );
    return apiSuccess(await deps.list(tenant.organization.id));
  });

  return { getLowStockItems };
}
