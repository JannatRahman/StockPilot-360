import { apiRequest } from "@/lib/api-client";

export interface CatalogProduct {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  reorderLevel: string;
  status: "Active" | "Archived";
  createdAt: string;
  updatedAt: string;
}

export interface CatalogCategory {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
}

interface ApiPage<T> {
  items: T[];
  totalPages: number;
}
interface ApiProduct extends Omit<CatalogProduct, "status"> {
  status: "ACTIVE" | "ARCHIVED";
}

export type ProductWrite = Pick<CatalogProduct, "sku" | "name"> &
  Partial<Pick<CatalogProduct, "description" | "categoryId" | "status">> &
  { reorderLevel?: string | number };
export type ProductUpdate = Partial<ProductWrite>;
export type CategoryWrite = Pick<CatalogCategory, "name"> &
  Partial<Pick<CatalogCategory, "description">>;

async function fetchAllPages<T>(path: string): Promise<T[]> {
  const first = await apiRequest<ApiPage<T>>(path, {
    query: { page: 1, pageSize: 100 },
  });
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) =>
      apiRequest<ApiPage<T>>(path, {
        query: { page: index + 2, pageSize: 100 },
      }),
    ),
  );
  return [first, ...rest].flatMap((page) => page.items);
}

function toCatalogProduct(row: ApiProduct): CatalogProduct {
  return { ...row, status: row.status === "ARCHIVED" ? "Archived" : "Active" };
}

function productPayload(input: ProductWrite | ProductUpdate): Record<string, unknown> {
  return {
    ...input,
    ...(input.status !== undefined
      ? { status: input.status === "Archived" ? "ARCHIVED" : "ACTIVE" }
      : {}),
  };
}

export function listCatalogProducts(): Promise<CatalogProduct[]> {
  return fetchAllPages<ApiProduct>("/api/v1/products").then((rows) => rows.map(toCatalogProduct));
}

export function createCatalogProduct(input: ProductWrite): Promise<CatalogProduct> {
  return apiRequest<ApiProduct>("/api/v1/products", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(productPayload(input)),
  }).then(toCatalogProduct);
}

export function updateCatalogProduct(
  productId: string,
  input: ProductUpdate,
): Promise<CatalogProduct> {
  return apiRequest<ApiProduct>(`/api/v1/products/${productId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(productPayload(input)),
  }).then(toCatalogProduct);
}

export function archiveCatalogProduct(productId: string): Promise<CatalogProduct> {
  return updateCatalogProduct(productId, { status: "Archived" });
}

export function listCatalogCategories(): Promise<CatalogCategory[]> {
  return fetchAllPages<CatalogCategory>("/api/v1/categories");
}

export function createCatalogCategory(input: CategoryWrite): Promise<CatalogCategory> {
  return apiRequest<CatalogCategory>("/api/v1/categories", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function updateCatalogCategory(
  categoryId: string,
  input: Partial<CategoryWrite>,
): Promise<CatalogCategory> {
  return apiRequest<CatalogCategory>(`/api/v1/categories/${categoryId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function deleteCatalogCategory(categoryId: string): Promise<unknown> {
  return apiRequest(`/api/v1/categories/${categoryId}`, { method: "DELETE" });
}
