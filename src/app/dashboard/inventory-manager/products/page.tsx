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
import { ProductFormModal } from "@/components/dashboards/inventory-manager/ProductFormModal";
import { ProductDetailsModal } from "@/components/dashboards/inventory-manager/ProductDetailsModal";
import { InventoryLivePanel } from "@/components/dashboards/inventory-manager/InventoryLivePanel";
import {
  ConfirmDialog,
  EmptyState,
  PageHeader,
  PaginationControls,
  StatusBadge,
  formatDate,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import {
  exportToCsv,
  formatCents,
} from "@/lib/inventory-manager/calculations";
import type { Product } from "@/types/inventory-manager";

export default function InventoryProductsPage() {
  const {
    products,
    categories,
    warehouses,
    balances,
    movements,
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
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Product | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(
    "SKU-9901,8909901000011,Demo Thermal Sensor,Electronics & IoT,Standard,45.00,72.00"
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  const onHandByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of balances) {
      map.set(b.productId, (map.get(b.productId) ?? 0) + b.onHandQty);
    }
    return map;
  }, [balances]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        const matchesSearch =
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q);
        const matchesCat =
          categoryFilter === "all" || p.categoryId === categoryFilter;
        const matchesType =
          typeFilter === "all" || p.productType === typeFilter;
        const matchesStatus =
          statusFilter === "all" || p.status === statusFilter;
        return matchesSearch && matchesCat && matchesType && matchesStatus;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === "name") cmp = a.name.localeCompare(b.name);
        else if (sortBy === "cost") cmp = a.costPriceCents - b.costPriceCents;
        else cmp = a.updatedAt.localeCompare(b.updatedAt);
        return sortDir === "asc" ? cmp : -cmp;
      });
  }, [products, search, categoryFilter, typeFilter, statusFilter, sortBy, sortDir]);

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
        p.barcode,
        p.name,
        categories.find((c) => c.id === p.categoryId)?.name ?? "",
        p.productType,
        p.unitOfMeasurement,
        (p.costPriceCents / 100).toFixed(2),
        (p.sellingPriceCents / 100).toFixed(2),
        onHandByProduct.get(p.id) ?? 0,
        p.status,
      ])
    );
    setFeedback("Exported filtered mock product catalog to CSV.");
  };

  const handleImportSubmit = (e: React.FormEvent) => {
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
        categories.find(
          (c) => c.name.toLowerCase() === (catName ?? "").toLowerCase()
        ) ?? categories[0];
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
    const count = importProducts(parsed);
    setImportOpen(false);
    setFeedback(`Added ${count} product(s) to local demo catalog.`);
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
        description="Manage your organization's product catalog, pricing, and thresholds."
        badge={`${products.length} SKUs`}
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
              placeholder="Search by name, SKU, or barcode..."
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
            {categories
              .filter((c) => c.parentId === null)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>

          <select
            aria-label="Filter by product type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B]"
          >
            <option value="all">All Types</option>
            <option value="Standard">Standard</option>
            <option value="Perishable">Perishable</option>
            <option value="Serialized">Serialized</option>
            <option value="Variant">Variant</option>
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
            <option value="Draft">Draft</option>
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
                      onClick={() => handleSort("cost")}
                      className="inline-flex items-center gap-1 hover:text-[#1A120B]"
                    >
                      Cost / Sell <ArrowUpDown className="h-3 w-3" />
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
                    categories.find((c) => c.id === p.categoryId)?.name ?? "—";
                  const totalOnHand = onHandByProduct.get(p.id) ?? 0;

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
                              {p.brand}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-mono font-medium text-[#1A120B]">
                          {p.sku}
                        </p>
                        <p className="font-mono text-[10px] text-slate-400">
                          {p.barcode}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-slate-700">{catName}</td>
                      <td className="px-3 py-3 text-slate-600">
                        {p.productType} • {p.unitOfMeasurement}
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-[#1A120B]">
                          {formatCents(p.costPriceCents)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Sell: {formatCents(p.sellingPriceCents)}
                        </p>
                      </td>
                      <td className="px-3 py-3 font-semibold text-[#1A120B]">
                        {formatNumber(totalOnHand)}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge
                          status={
                            p.status === "Active"
                              ? "active"
                              : p.status === "Draft"
                              ? "trial"
                              : "disabled"
                          }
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
        categories={categories}
        onClose={() => setFormOpen(false)}
        onSave={(data) => {
          if (editingProduct) {
            updateProduct(editingProduct.id, data);
            setFeedback(`Updated "${data.name}" in local demo state.`);
          } else {
            addProduct(data);
            setFeedback(`Added "${data.name}" to local demo catalog.`);
          }
        }}
      />

      <ProductDetailsModal
        product={detailProduct}
        categories={categories}
        warehouses={warehouses}
        balances={balances}
        movements={movements}
        onClose={() => setDetailProduct(null)}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={`Archive ${archiveTarget?.name}?`}
        description={
          (onHandByProduct.get(archiveTarget?.id ?? "") ?? 0) > 0
            ? `Warning: This product currently has ${onHandByProduct.get(
                archiveTarget?.id ?? ""
              )} on-hand unit(s) across warehouses. Archiving hides it from active catalog selection without deleting historical records.`
            : "Archiving marks this product as Archived in local demo state."
        }
        confirmLabel="Archive Product"
        confirmTone="danger"
        onConfirm={() => {
          if (!archiveTarget) return;
          archiveProduct(archiveTarget.id);
          setFeedback(`Archived "${archiveTarget.name}" locally.`);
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
