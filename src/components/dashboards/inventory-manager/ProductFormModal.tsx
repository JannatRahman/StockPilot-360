"use client";

import React, { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { CatalogProduct } from "@/lib/inventory-catalog-api";
import type {
  Product,
  ProductCategory,
  ProductStatus,
  ProductType,
  ProductVariant,
} from "@/types/inventory-manager";

export function getSelectableProductCategories(
  categories: readonly ProductCategory[],
): ProductCategory[] {
  return categories.filter((category) => category.parentId === undefined || category.parentId === null);
}

interface ProductFormModalProps {
  open: boolean;
  initialProduct?: Product | CatalogProduct | null;
  categories: ProductCategory[];
  onClose: () => void;
  onSave: (data: Omit<Product, "id" | "createdAt" | "updatedAt">) => void;
}

interface Errors {
  name?: string;
  sku?: string;
  barcode?: string;
  categoryId?: string;
  costPrice?: string;
  sellingPrice?: string;
  minStock?: string;
  maxStock?: string;
  reorderLevel?: string;
}

function ProductFormBody({
  initialProduct,
  categories,
  onClose,
  onSave,
}: Omit<ProductFormModalProps, "open">) {
  const parentCategories = getSelectableProductCategories(categories);

  const [name, setName] = useState(initialProduct?.name ?? "");
  const [sku, setSku] = useState(initialProduct?.sku ?? "");
  const [barcode, setBarcode] = useState(
    initialProduct && "barcode" in initialProduct ? initialProduct.barcode : ""
  );
  const [description, setDescription] = useState(
    initialProduct?.description ?? ""
  );
  const [imageUrl, setImageUrl] = useState(
    initialProduct && "imageUrl" in initialProduct ? initialProduct.imageUrl : ""
  );
  const [categoryId, setCategoryId] = useState(
    initialProduct?.categoryId ?? parentCategories[0]?.id ?? ""
  );
  const [subcategoryId, setSubcategoryId] = useState<string>(
    initialProduct && "subcategoryId" in initialProduct ? initialProduct.subcategoryId ?? "" : ""
  );
  const [productType, setProductType] = useState<ProductType>(
    initialProduct && "productType" in initialProduct ? initialProduct.productType : "Standard"
  );
  const [brand, setBrand] = useState(
    initialProduct && "brand" in initialProduct ? initialProduct.brand : ""
  );
  const [unitOfMeasurement, setUnitOfMeasurement] = useState(
    initialProduct && "unitOfMeasurement" in initialProduct ? initialProduct.unitOfMeasurement : ""
  );
  const [costPrice, setCostPrice] = useState(
    initialProduct && "costPriceCents" in initialProduct
      ? (initialProduct.costPriceCents / 100).toFixed(2)
      : ""
  );
  const [sellingPrice, setSellingPrice] = useState(
    initialProduct && "sellingPriceCents" in initialProduct
      ? (initialProduct.sellingPriceCents / 100).toFixed(2)
      : ""
  );
  const [minStockLevel, setMinStockLevel] = useState(
    initialProduct && "minStockLevel" in initialProduct ? String(initialProduct.minStockLevel) : ""
  );
  const [maxStockLevel, setMaxStockLevel] = useState(
    initialProduct && "maxStockLevel" in initialProduct ? String(initialProduct.maxStockLevel) : ""
  );
  const [reorderLevel, setReorderLevel] = useState(
    initialProduct && "reorderLevel" in initialProduct ? String(initialProduct.reorderLevel) : ""
  );
  const [status, setStatus] = useState<ProductStatus>(
    initialProduct?.status ?? "Active"
  );
  const [variants, setVariants] = useState<ProductVariant[]>(
    initialProduct && "variants" in initialProduct ? initialProduct.variants : []
  );
  const [errors, setErrors] = useState<Errors>({});

  const subcategories = categories.filter((c) => c.parentId === categoryId);

  const addVariantRow = () => {
    setVariants((prev) => [
      ...prev,
      {
        id: `var-${Date.now()}-${prev.length}`,
        name: "",
        skuSuffix: "",
        attributes: "",
      },
    ]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Errors = {};
    if (!name.trim()) nextErrors.name = "Product name is required.";
    if (!sku.trim()) nextErrors.sku = "SKU is required.";
    if (!categoryId) nextErrors.categoryId = "Category is required.";

    const cp = Number(costPrice);
    const sp = Number(sellingPrice);
    const minS = Number(minStockLevel);
    const maxS = Number(maxStockLevel);

    if (costPrice && (Number.isNaN(cp) || cp < 0))
      nextErrors.costPrice = "Enter a valid non-negative cost price.";
    if (sellingPrice && (Number.isNaN(sp) || sp < 0))
      nextErrors.sellingPrice = "Enter a valid non-negative selling price.";
    if (minStockLevel && (Number.isNaN(minS) || minS < 0))
      nextErrors.minStock = "Minimum stock must be 0 or greater.";
    if (maxStockLevel && (Number.isNaN(maxS) || maxS < minS))
      nextErrors.maxStock = "Maximum stock must be >= minimum stock.";
    const reorder = reorderLevel.trim() === "" ? minS : Number(reorderLevel);
    if (!Number.isFinite(reorder) || reorder < 0 || (reorderLevel.trim() !== "" && !/^\d{1,14}(?:\.\d{1,4})?$/.test(reorderLevel.trim())))
      nextErrors.reorderLevel = "Reorder level must be a non-negative quantity with up to 4 decimal places.";

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    onSave({
      name: name.trim(),
      sku: sku.trim(),
      barcode: barcode.trim(),
      description: description.trim(),
      imageUrl: imageUrl.trim(),
      categoryId,
      subcategoryId: subcategoryId || null,
      productType,
      brand: brand.trim() || "Generic",
      unitOfMeasurement: unitOfMeasurement.trim() || "Unit",
      costPriceCents: Math.round(cp * 100),
      sellingPriceCents: Math.round(sp * 100),
      minStockLevel: minS,
      maxStockLevel: maxS,
      reorderLevel: reorder,
      status,
      variants: variants.filter((v) => v.name.trim()),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-[#D5CEA3] pb-3">
          <h2 className="text-base font-semibold text-[#1A120B]">
            {initialProduct ? `Edit Product: ${initialProduct.name}` : "Add New Product"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
          <p className="rounded-lg bg-[#FAF8F2] p-3 text-[11px] text-slate-600">
            The catalog API persists SKU, name, description, category, and status. Barcode, pricing, stock thresholds, variants, and other fields shown here are not persisted yet.
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Product Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              />
              {errors.name ? (
                <p className="mt-1 text-rose-600">{errors.name}</p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Brand
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                SKU *
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              />
              {errors.sku ? (
                <p className="mt-1 text-rose-600">{errors.sku}</p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Barcode *
              </label>
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              />
              {errors.barcode ? (
                <p className="mt-1 text-rose-600">{errors.barcode}</p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Unit of Measurement
              </label>
              <input
                type="text"
                value={unitOfMeasurement}
                onChange={(e) => setUnitOfMeasurement(e.target.value)}
                placeholder="Unit, Case, Roll..."
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Category *
              </label>
              <select
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setSubcategoryId("");
                }}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              >
                {parentCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Subcategory
              </label>
              <select
                value={subcategoryId}
                onChange={(e) => setSubcategoryId(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              >
                <option value="">None</option>
                {subcategories.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Product Type
              </label>
              <select
                value={productType}
                onChange={(e) => setProductType(e.target.value as ProductType)}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              >
                <option value="Standard">Standard</option>
                <option value="Perishable">Perishable</option>
                <option value="Serialized">Serialized</option>
                <option value="Variant">Variant</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProductStatus)}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B] focus:border-[#3C2A21] focus:outline-none"
              >
                <option value="Active">Active</option>
                <option value="Archived">Archived</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Cost Price ($)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
              />
              {errors.costPrice ? (
                <p className="mt-1 text-rose-600">{errors.costPrice}</p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Selling Price ($)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
              />
              {errors.sellingPrice ? (
                <p className="mt-1 text-rose-600">{errors.sellingPrice}</p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Min Stock
              </label>
              <input
                type="number"
                min={0}
                value={minStockLevel}
                onChange={(e) => setMinStockLevel(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
              />
              {errors.minStock ? (
                <p className="mt-1 text-rose-600">{errors.minStock}</p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Max Stock
              </label>
              <input
                type="number"
                min={0}
                value={maxStockLevel}
                onChange={(e) => setMaxStockLevel(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
              />
              {errors.maxStock ? (
                <p className="mt-1 text-rose-600">{errors.maxStock}</p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Reorder Level
              </label>
              <input
                type="number"
                min={0}
                step="0.0001"
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
              />
              {errors.reorderLevel ? (
                <p className="mt-1 text-rose-600">{errors.reorderLevel}</p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#1A120B]">
                Product Image URL (Optional)
              </label>
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://example.com/product.png"
                className="w-full rounded-lg border border-[#D5CEA3] px-3 py-2 text-sm text-[#1A120B]"
              />
            </div>
          </div>

          {productType === "Variant" ? (
            <div className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-semibold text-[#1A120B]">
                  Product Variants
                </span>
                <button
                  type="button"
                  onClick={addVariantRow}
                  className="inline-flex items-center gap-1 rounded-md bg-[#1A120B] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#3C2A21]"
                >
                  <Plus className="h-3 w-3" />
                  Add Variant
                </button>
              </div>
              {variants.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  No variants added yet. Click Add Variant to define size,
                  color, or SKU suffix.
                </p>
              ) : (
                <div className="space-y-2">
                  {variants.map((v, idx) => (
                    <div key={v.id} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                      <input
                        type="text"
                        placeholder="Variant (e.g. Large)"
                        value={v.name}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, name: e.target.value } : item
                            )
                          )
                        }
                        className="rounded border border-[#D5CEA3] bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="SKU Suffix (-L)"
                        value={v.skuSuffix}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, skuSuffix: e.target.value }
                                : item
                            )
                          )
                        }
                        className="rounded border border-[#D5CEA3] bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Attributes (Size: L, Color: Gray)"
                        value={v.attributes}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, attributes: e.target.value }
                                : item
                            )
                          )
                        }
                        className="rounded border border-[#D5CEA3] bg-white px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setVariants((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="inline-flex items-center justify-center rounded border border-rose-200 bg-rose-50 px-2 py-1 text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          <div className="flex justify-end gap-2.5 border-t border-[#D5CEA3] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#D5CEA3] bg-white px-4 py-2 font-medium text-[#1A120B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#1A120B] px-4 py-2 font-medium text-white hover:bg-[#3C2A21]"
            >
              {initialProduct ? "Save Product Changes" : "Create Product"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ProductFormModal({
  open,
  initialProduct,
  categories,
  onClose,
  onSave,
}: ProductFormModalProps) {
  if (!open) return null;
  return (
    <ProductFormBody
      key={initialProduct?.id ?? "new-product"}
      initialProduct={initialProduct}
      categories={categories}
      onClose={onClose}
      onSave={onSave}
    />
  );
}
