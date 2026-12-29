import { afterEach, describe, expect, it, vi } from "vitest";
import {
  archiveCatalogProduct,
  createCatalogCategory,
  createCatalogProduct,
  deleteCatalogCategory,
  listCatalogCategories,
  listCatalogProducts,
  updateCatalogCategory,
  updateCatalogProduct,
} from "@/lib/inventory-catalog-api";
import { toInventoryCategory } from "@/components/dashboards/inventory-manager/InventoryContext";
import { getSelectableProductCategories } from "@/components/dashboards/inventory-manager/ProductFormModal";
import type { ProductCategory } from "@/types/inventory-manager";

const product = {
  id: "product-1",
  sku: "SKU-1",
  name: "Widget",
  description: "A widget",
  categoryId: "category-1",
  status: "ACTIVE",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
};
const category = {
  id: "category-1",
  name: "Hardware",
  description: "Tools",
  createdAt: "2026-12-01T00:00:00.000Z",
};

function success(data: unknown, meta?: Record<string, unknown>) {
  return new Response(JSON.stringify({ ok: true, data, ...(meta ? { meta } : {}) }));
}

function requestBody(call: readonly unknown[]) {
  const init = call[1] as RequestInit | undefined;
  return JSON.parse(String(init?.body));
}

function expectNoBrowserOrganizationId(fetchMock: ReturnType<typeof vi.fn>) {
  for (const call of fetchMock.mock.calls) {
    const url = new URL(String(call[0]), "http://localhost");
    expect(url.searchParams.has("organizationId")).toBe(false);
    const body = call[1]?.body;
    if (typeof body === "string") {
      expect(JSON.parse(body)).not.toHaveProperty("organizationId");
    }
    const headers = new Headers(call[1]?.headers);
    expect(headers.has("x-organization-id")).toBe(false);
  }
}

describe("inventory catalog client API operations", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lists all product pages through the standard unwrapped API response", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(success([product], { page: 1, pageSize: 1, total: 2, totalPages: 2 }))
      .mockResolvedValueOnce(success([{ ...product, id: "product-2", sku: "SKU-2" }], { page: 2, pageSize: 1, total: 2, totalPages: 2 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listCatalogProducts()).resolves.toMatchObject([
      { id: "product-1", status: "Active" },
      { id: "product-2", status: "Active" },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toContain("page=1&pageSize=100");
    expect(String(fetchMock.mock.calls[1][0])).toContain("page=2&pageSize=100");
    expectNoBrowserOrganizationId(fetchMock);
  });

  it("creates products using only supported fields and maps the API status", async () => {
    const fetchMock = vi.fn().mockResolvedValue(success(product));
    vi.stubGlobal("fetch", fetchMock);

    await expect(createCatalogProduct({
      sku: "SKU-1", name: "Widget", description: "A widget", categoryId: "category-1", status: "Active",
    })).resolves.toMatchObject({ id: "product-1", status: "Active" });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: "POST", credentials: "include" });
    expect(requestBody(fetchMock.mock.calls[0])).toEqual({
      sku: "SKU-1", name: "Widget", description: "A widget", categoryId: "category-1", status: "ACTIVE",
    });
    expectNoBrowserOrganizationId(fetchMock);
  });

  it("keeps API and confirmed top-level categories selectable and submits the API category ID", async () => {
    const apiCategory: ProductCategory = {
      id: "api-category-1",
      name: "API Category",
      description: "Catalog category",
      status: null,
      createdAt: category.createdAt,
    };
    const demoTopLevelCategory: ProductCategory = {
      id: "demo-category-1",
      name: "Demo Category",
      description: "Seeded category",
      parentId: null,
      status: "Active",
      createdAt: category.createdAt,
    };
    const demoChildCategory: ProductCategory = {
      ...demoTopLevelCategory,
      id: "demo-child-1",
      parentId: demoTopLevelCategory.id,
    };
    const selectable = getSelectableProductCategories([
      apiCategory,
      demoTopLevelCategory,
      demoChildCategory,
    ]);
    expect(selectable.map(({ id }) => id)).toEqual([
      apiCategory.id,
      demoTopLevelCategory.id,
    ]);
    expect(apiCategory.parentId).toBeUndefined();
    expect(demoTopLevelCategory.parentId).toBeNull();

    const fetchMock = vi.fn().mockResolvedValue(success({
      ...product,
      categoryId: apiCategory.id,
    }));
    vi.stubGlobal("fetch", fetchMock);
    await createCatalogProduct({
      sku: "SKU-API-CATEGORY",
      name: "Selectable API Product",
      categoryId: selectable[0].id,
    });
    expect(requestBody(fetchMock.mock.calls[0])).toMatchObject({
      sku: "SKU-API-CATEGORY",
      categoryId: apiCategory.id,
    });
  });

  it("updates supported product fields and archives through the supported status patch", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(success({ ...product, name: "Updated Widget" }))
      .mockResolvedValueOnce(success({ ...product, status: "ARCHIVED" }));
    vi.stubGlobal("fetch", fetchMock);

    await updateCatalogProduct("product-1", { name: "Updated Widget", description: "Updated" });
    expect(fetchMock.mock.calls[0][1]?.method).toBe("PATCH");
    expect(requestBody(fetchMock.mock.calls[0])).toEqual({ name: "Updated Widget", description: "Updated" });

    await expect(archiveCatalogProduct("product-1")).resolves.toMatchObject({ status: "Archived" });
    expect(fetchMock.mock.calls[1][1]?.method).toBe("PATCH");
    expect(requestBody(fetchMock.mock.calls[1])).toEqual({ status: "ARCHIVED" });
    expectNoBrowserOrganizationId(fetchMock);
  });

  it("lists categories and creates, updates, and deletes through the existing endpoints", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(success([category], { page: 1, pageSize: 100, total: 1, totalPages: 1 }))
      .mockResolvedValueOnce(success(category))
      .mockResolvedValueOnce(success({ ...category, name: "Tools" }))
      .mockResolvedValueOnce(success({ deleted: true, categoryId: "category-1" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listCatalogCategories()).resolves.toEqual([category]);
    expect(toInventoryCategory(category)).toMatchObject({
      id: "category-1",
      name: "Hardware",
      status: null,
    });
    expect(toInventoryCategory(category).parentId).toBeUndefined();
    await createCatalogCategory({ name: "Hardware", description: "Tools" });
    expect(fetchMock.mock.calls[1][1]?.method).toBe("POST");
    expect(requestBody(fetchMock.mock.calls[1])).toEqual({ name: "Hardware", description: "Tools" });

    await updateCatalogCategory("category-1", { name: "Tools" });
    expect(fetchMock.mock.calls[2][1]?.method).toBe("PATCH");
    expect(requestBody(fetchMock.mock.calls[2])).toEqual({ name: "Tools" });

    await deleteCatalogCategory("category-1");
    expect(fetchMock.mock.calls[3][1]?.method).toBe("DELETE");
    expectNoBrowserOrganizationId(fetchMock);
  });

  it("surfaces authorization and conflict failures from product and category operations", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: false, error: { message: "Forbidden" } }), { status: 403 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: false, error: { message: "Category is in use" } }), { status: 409 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(updateCatalogProduct("product-1", { name: "No access" })).rejects.toMatchObject({ status: 403, message: "Forbidden" });
    await expect(deleteCatalogCategory("category-1")).rejects.toMatchObject({ status: 409, message: "Category is in use" });
    expectNoBrowserOrganizationId(fetchMock);
  });
});
