import { PERMISSIONS } from "@/lib/permissions";
import { authorizeRequest } from "@/server/middleware/authorize";
import { parseJsonBody } from "@/server/middleware/validate-request";
import { updateProductSchema } from "@/server/modules/products/products.schemas";
import {
  deleteProduct,
  getProduct,
  updateProduct,
} from "@/server/modules/products/products.service";
import { BadRequestError } from "@/server/shared/errors/app-error";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";

export const GET = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ productId: string }> },
  ) => {
    const { productId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.PRODUCT_READ, {
      request,
    });
    const product = await getProduct(tenant.organization.id, productId);
    return apiSuccess(product);
  },
);

export const PATCH = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ productId: string }> },
  ) => {
    const { productId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.PRODUCT_UPDATE, {
      request,
    });
    const body = await parseJsonBody(request, updateProductSchema);

    if (
      body.sku === undefined &&
      body.name === undefined &&
      body.description === undefined &&
      body.categoryId === undefined &&
      body.status === undefined &&
      body.reorderLevel === undefined
    ) {
      throw new BadRequestError("At least one field must be provided to update.");
    }

    const updated = await updateProduct(
      tenant.organization.id,
      tenant.user.id,
      productId,
      body,
    );
    return apiSuccess(updated);
  },
);

export const DELETE = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ productId: string }> },
  ) => {
    const { productId } = await context.params;
    const tenant = await authorizeRequest(PERMISSIONS.PRODUCT_DELETE, {
      request,
    });
    await deleteProduct(tenant.organization.id, tenant.user.id, productId);
    return apiSuccess({ deleted: true, productId });
  },
);
