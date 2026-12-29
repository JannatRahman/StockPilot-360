"use client";

import React, { useMemo, useState } from "react";
import {
  Archive,
  ArrowUpDown,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  Plus,
  RotateCcw,
  Search,
  Upload,
  X,
} from "lucide-react";
import { useInventory } from "@/components/dashboards/inventory-manager/InventoryContext";
import {
  getSelectableProductCategories,
  ProductFormModal,
} from "@/components/dashboards/inventory-manager/ProductFormModal";
import { ProductDetailsModal } from "@/components/dashboards/inventory-manager/ProductDetailsModal";
import { InventoryLivePanel } from "@/components/dashboards/inventory-manager/InventoryLivePanel";
import {
  ConfirmDialog,
  EmptyState,
  PageHeader,
  PaginationControls,
  StatusBadge,
  formatDate,
} from "@/components/dashboards/super-admin/ui";
import {
  exportToCsv,
} from "@/lib/inventory-manager/calculations";
import type { CatalogProduct } from "@/lib/inventory-catalog-api";
import type { Product } from "@/types/inventory-manager";

export default function InventoryProductsPage() {
  const {
    catalogProducts,
    catalogCategories,
    categories: demoCategories,
    catalogLoading,
    catalogError,
    addProduct,
    updateProduct,
    archiveProduct,
    importProducts,
  } = useInventory();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"name" | "cost" | "updatedAt">("updatedAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [pageSize, setPageSize] = useState(8);
  const [currentPage, setCurrentPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<CatalogProduct | null>(null);
  const [detailProduct, setDetailProduct] = useState<CatalogProduct | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<CatalogProduct | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(
    "SKU-9901,8909901000011,Demo Thermal Sensor,Electronics & IoT,Standard,45.00,72.00"
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalogProducts
      .filter((p) => {
        const matchesSearch =
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q);
        const matchesCat =
          categoryFilter === "all" || p.categoryId === categoryFilter;
        const matchesType = typeFilter === "all";
        const matchesStatus =
          statusFilter === "all" || p.status === statusFilter;
        return matchesSearch && matchesCat && matchesType && matchesStatus;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === "name") cmp = a.name.localeCompare(b.name);
        else if (sortBy === "cost") cmp = 0;
        else cmp = a.updatedAt.localeCompare(b.updatedAt);
        return sortDir === "asc" ? cmp : -cmp;
      });
  }, [catalogProducts, search, categoryFilter, typeFilter, statusFilter, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const handleSort = (col: "name" | "cost" | "updatedAt") => {
    if (sortBy === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortBy(col);
      setSortDir("asc");
    }
  };

  const handleExportCsv = () => {
    exportToCsv(
      "stockpilot-products.csv",
      [
        "SKU",
        "Barcode",
        "Name",
        "Category",
        "Type",
        "UOM",
        "Cost Price",
        "Selling Price",
        "On-Hand",
        "Status",
      ],
      filtered.map((p) => [
        p.sku,
        "",
        p.name,
        catalogCategories.find((c) => c.id === p.categoryId)?.name ?? "",
        "",
        "",
        "",
        "",
        "",
        p.status,
      ])
    );
    setFeedback("Exported filtered product catalog to CSV.");
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = csvText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed = lines.map((line) => {
      const [sku, barcode, name, catName, type, cost, sell] = line
        .split(",")
        .map((s) => s.trim());
      const cat =
        demoCategories.find(
          (c) => c.name.toLowerCase() === (catName ?? "").toLowerCase()
        ) ?? demoCategories[0];
      return {
        sku: sku || `SKU-${Date.now()}`,
        barcode: barcode || "8900000000000",
        name: name || "Imported Demo Product",
        description: "Imported via frontend CSV preview.",
        imageUrl: "",
        categoryId: cat?.id ?? "cat-elec",
        subcategoryId: null,
        productType: (["Standard", "Perishable", "Serialized", "Variant"].includes(
          type ?? ""
        )
          ? type
          : "Standard") as Product["productType"],
        brand: "Imported",
        unitOfMeasurement: "Unit",
        costPriceCents: Math.round((Number(cost) || 10) * 100),
        sellingPriceCents: Math.round((Number(sell) || 15) * 100),
        minStockLevel: 15,
        maxStockLevel: 80,
        reorderLevel: 25,
        status: "Active" as const,
        variants: [],
      };
    });
    const count = await importProducts(parsed);
    setImportOpen(false);
    setFeedback(`Added ${count} product(s) to local demo catalog. CSV import is not available in the API.`);
  };

  const resetFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setTypeFilter("all");
    setStatusFilter("all");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products"
        description="Manage your organization's product catalog. Pricing, thresholds, and stock data are not connected yet."
        badge={`${catalogProducts.length} SKUs`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
            >
              <Upload className="h-3.5 w-3.5" />
              Import CSV
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5CEA3] bg-white px-3 py-2 text-xs font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]"
            >
              <Plus className="h-4 w-4" />
              Add Product
            </button>
          </div>
        }
      />

      <InventoryLivePanel />

      {catalogLoading ? <p role="status" className="rounded-lg border border-[#D5CEA3] bg-white px-4 py-3 text-xs text-slate-600">Loading products and categories…</p> : null}
      {catalogError ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">Unable to load the product catalog: {catalogError}</p> : null}
      {actionError ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">{actionError}</p> : null}

      {feedback ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Search & Filters */}
      <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by name or SKU..."
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pl-9 pr-3 text-xs text-[#1A120B]"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B]"
          >
            <option value="all">All Categories</option>
            {getSelectableProductCategories(catalogCategories)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>

          <select
            aria-label="Filter by product type (not connected)"
            value={typeFilter}
            disabled
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B]"
          >
            <option value="all">Product type not connected</option>
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B]"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Archived">Archived</option>
          </select>

          <div className="flex items-center gap-2">
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-2.5 py-2 text-xs text-[#1A120B]"
            >
              <option value={8}>8 / page</option>
              <option value={15}>15 / page</option>
              <option value={25}>25 / page</option>
            </select>
            <button
              type="button"
              onClick={resetFilters}
              title="Reset filters"
              className="inline-flex shrink-0 items-center rounded-lg border border-[#D5CEA3] bg-white p-2 text-xs text-[#1A120B] hover:bg-[#FAF8F2]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Product Table */}
      {paginated.length === 0 ? (
        <EmptyState
          title="No products match your filters"
          description="Try adjusting your search query, category, or status filter."
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-4 py-3.5 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("name")}
                      className="inline-flex items-center gap-1 hover:text-[#1A120B]"
                    >
                      Product <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3.5 font-medium">SKU / Barcode</th>
                  <th className="px-3 py-3.5 font-medium">Category</th>
                  <th className="px-3 py-3.5 font-medium">Type / UOM</th>
                  <th className="px-3 py-3.5 font-medium">
                    <button
                      type="button"
                      disabled
                      aria-label="Cost and selling price are not connected"
                      className="inline-flex cursor-not-allowed items-center gap-1"
                    >
                      Cost / Sell —
                    </button>
                  </th>
                  <th className="px-3 py-3.5 font-medium">On-Hand</th>
                  <th className="px-3 py-3.5 font-medium">Status</th>
                  <th className="px-3 py-3.5 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("updatedAt")}
                      className="inline-flex items-center gap-1 hover:text-[#1A120B]"
                    >
                      Updated <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {paginated.map((p) => {
                  const catName =
                    catalogCategories.find((c) => c.id === p.categoryId)?.name ?? "—";


                  return (
                    <tr key={p.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#D5CEA3]/70 text-[10px] font-bold text-[#1A120B]">
                            {p.name.slice(0, 2).toUpperCase()}
                          </span>
                          <div>
                            <p className="font-semibold text-[#1A120B]">
                              {p.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              —
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-mono font-medium text-[#1A120B]">
                          {p.sku}
                        </p>
                        <p className="font-mono text-[10px] text-slate-400">
                          Not connected
                        </p>
                      </td>
                      <td className="px-3 py-3 text-slate-700">{catName}</td>
                      <td className="px-3 py-3 text-slate-600">
                          Not connected
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-[#1A120B]">
                          Not connected
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Selling price not connected
                        </p>
                      </td>
                      <td className="px-3 py-3 font-semibold text-[#1A120B]">
                        Not connected
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge
                          status={p.status === "Active" ? "active" : "disabled"}
                          label={p.status}
                        />
                      </td>
                      <td className="px-3 py-3 text-slate-500">
                        {formatDate(p.updatedAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailProduct(p)}
                            title="View details"
                            className="rounded-md border border-[#D5CEA3] bg-white p-1.5 text-[#1A120B] hover:bg-[#FAF8F2]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(p);
                              setFormOpen(true);
                            }}
                            title="Edit product"
                            className="rounded-md border border-[#D5CEA3] bg-white p-1.5 text-[#1A120B] hover:bg-[#FAF8F2]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          {p.status !== "Archived" ? (
                            <button
                              type="button"
                              onClick={() => setArchiveTarget(p)}
                              title="Archive product"
                              className="rounded-md border border-amber-200 bg-amber-50 p-1.5 text-amber-800 hover:bg-amber-100"
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationControls
            currentPage={safePage}
            totalPages={totalPages}
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      <ProductFormModal
        open={formOpen}
        initialProduct={editingProduct}
        categories={catalogCategories}
        onClose={() => setFormOpen(false)}
        onSave={async (data) => {
          if (editingProduct) {
            try {
              await updateProduct(editingProduct.id, data);
              setFeedback(`Updated "${data.name}" in the product catalog. API-supported fields are saved; pricing and other UI-only fields are not persisted.`);
            } catch (error) {
              setActionError(error instanceof Error ? error.message : "Unable to update product.");
            }
          } else {
            try {
              await addProduct(data);
              setFeedback(`Added "${data.name}" to the product catalog. API-supported fields are saved; pricing and other UI-only fields are not persisted.`);
            } catch (error) {
              setActionError(error instanceof Error ? error.message : "Unable to create product.");
            }
          }
        }}
      />

      <ProductDetailsModal
        product={detailProduct}
        categories={catalogCategories}
        warehouses={[]}
        balances={[]}
        movements={[]}
        onClose={() => setDetailProduct(null)}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={`Archive ${archiveTarget?.name}?`}
        description="Archiving marks this product as Archived in the API catalog. Stock quantities are not available in this catalog view."
        confirmLabel="Archive Product"
        confirmTone="danger"
        onConfirm={() => {
          if (!archiveTarget) return;
          void archiveProduct(archiveTarget.id).then(
            () => setFeedback(`Archived "${archiveTarget.name}" in the product catalog.`),
            (error: unknown) => setActionError(error instanceof Error ? error.message : "Unable to archive product."),
          );
        }}
        onClose={() => setArchiveTarget(null)}
      />

      {/* Frontend-only CSV Import Preview Modal */}
      {importOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleImportSubmit}
            className="w-full max-w-lg rounded-xl border border-[#D5CEA3] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#D5CEA3] pb-3">
              <h2 className="text-base font-semibold text-[#1A120B]">
                Import Products (Frontend CSV Preview)
              </h2>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <p className="text-slate-600">
                Paste CSV rows in format:{" "}
                <code className="rounded bg-[#FAF8F2] px-1">
                  SKU,Barcode,Name,Category,Type,Cost,Selling
                </code>
              </p>
              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full rounded-lg border border-[#D5CEA3] p-3 font-mono text-xs text-[#1A120B]"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-lg border border-[#D5CEA3] bg-white px-4 py-2 text-xs font-medium text-[#1A120B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]"
              >
                Import to Demo Catalog
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
