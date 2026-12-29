"use client";

import React, { useMemo, useState } from "react";
import {
  Archive,
  ArrowUpDown,
  CheckCircle2,
  Edit3,
  FolderTree,
  Package,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useInventory } from "@/components/dashboards/inventory-manager/InventoryContext";
import { CategoryFormModal } from "@/components/dashboards/inventory-manager/CategoryFormModal";
import {
  ConfirmDialog,
  EmptyState,
  KpiCard,
  PageHeader,
  StatusBadge,
  formatDate,
} from "@/components/dashboards/super-admin/ui";
import type { ProductCategory } from "@/types/inventory-manager";

export default function InventoryCategoriesPage() {
  const {
    catalogCategories: categories,
    catalogProducts: products,
    catalogLoading,
    catalogError,
    addCategory,
    updateCategory,
    archiveCategory,
  } = useInventory();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [formOpen, setFormOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<ProductCategory | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ProductCategory | null>(
    null
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const productCountByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      if (p.categoryId) {
        map.set(p.categoryId, (map.get(p.categoryId) ?? 0) + 1);
      }
    }
    return map;
  }, [products]);

  const summary = useMemo(
    () => ({
      total: categories.length,
      active: categories.filter((c) => c.status === "Active").length,
      unavailable: categories.filter((c) => c.status === null).length,
      assigned: products.length,
    }),
    [categories, products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories
      .filter((c) => {
        const matchesSearch =
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q);
        const matchesStatus =
          statusFilter === "all" ||
          (statusFilter === "unavailable"
            ? c.status === null
            : c.status === statusFilter);
        return matchesSearch && matchesStatus;
      })
      .sort((a, b) => {
        const cmp = a.name.localeCompare(b.name);
        return sortDir === "asc" ? cmp : -cmp;
      });
  }, [categories, search, statusFilter, sortDir]);

  const getArchiveWarning = (cat: ProductCategory | null): string => {
    if (!cat) return "";
    const prodCount = productCountByCat.get(cat.id) ?? 0;
    const childCount = categories.filter((c) => c.parentId === cat.id).length;
    if (prodCount > 0 || childCount > 0) {
      return `Warning: "${cat.name}" has ${prodCount} assigned product(s) and ${childCount} subcategory(ies). The API blocks deletion while products still reference this category.`;
    }
    return `Delete "${cat.name}" from the catalog?`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categories"
        description="Organize your catalog using top-level categories and subcategories."
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingCat(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white hover:bg-[#3C2A21]"
          >
            <Plus className="h-4 w-4" />
            Add Category
          </button>
        }
      />

      {catalogLoading ? <p role="status" className="rounded-lg border border-[#D5CEA3] bg-white px-4 py-3 text-xs text-slate-600">Loading categories and products…</p> : null}
      {catalogError ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">Unable to load the catalog: {catalogError}</p> : null}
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

      {/* Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total Categories"
          value={summary.total}
          icon={FolderTree}
        />
        <KpiCard
          title="Active Categories"
          value={summary.active}
          icon={FolderTree}
        />
        <KpiCard
          title="Status Unavailable"
          value={summary.unavailable}
          icon={Archive}
        />
        <KpiCard
          title="Products Assigned"
          value={summary.assigned}
          icon={Package}
        />
      </section>

      {/* Filters */}
      <div className="rounded-xl border border-[#D5CEA3] bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search categories or descriptions..."
              className="w-full rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] py-2 pl-9 pr-3 text-xs text-[#1A120B]"
            />
          </div>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs text-[#1A120B]"
          >
            <option value="all">All Statuses</option>
            <option value="unavailable">Not connected</option>
            <option value="Active">Active</option>
            <option value="Archived">Archived</option>
          </select>
        </div>
      </div>

      {/* Category Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No categories found"
          description="Try clearing your search or status filter."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#D5CEA3] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D5CEA3] bg-[#FAF8F2] text-slate-500">
                <tr>
                  <th className="px-5 py-3.5 font-medium">
                    <button
                      type="button"
                      onClick={() =>
                        setSortDir((d) => (d === "asc" ? "desc" : "asc"))
                      }
                      className="inline-flex items-center gap-1 hover:text-[#1A120B]"
                    >
                      Category Name <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3.5 font-medium">Description</th>
                  <th className="px-4 py-3.5 font-medium">Parent Category</th>
                  <th className="px-4 py-3.5 font-medium">Assigned Products</th>
                  <th className="px-4 py-3.5 font-medium">Status</th>
                  <th className="px-4 py-3.5 font-medium">Created</th>
                  <th className="px-5 py-3.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5CEA3]/70">
                {filtered.map((cat) => {
                  const parentName =
                    cat.parentId === undefined
                      ? "Not connected"
                      : cat.parentId
                        ? categories.find((p) => p.id === cat.parentId)?.name ?? "—"
                        : "Top-Level";
                  return (
                    <tr key={cat.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-5 py-3.5 font-semibold text-[#1A120B]">
                        {cat.name}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {cat.description}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {parentName}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-[#1A120B]">
                        {productCountByCat.get(cat.id) ?? 0}
                      </td>
                      <td className="px-4 py-3.5">
                        {cat.status === null ? (
                          <span className="text-xs text-slate-500">Not connected</span>
                        ) : (
                          <StatusBadge
                            status={cat.status === "Active" ? "active" : "disabled"}
                            label={cat.status}
                          />
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-500">
                        {formatDate(cat.createdAt)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCat(cat);
                              setFormOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-[#D5CEA3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1A120B] hover:bg-[#FAF8F2]"
                          >
                            <Edit3 className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setArchiveTarget(cat)}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                          >
                            <Archive className="h-3 w-3" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <CategoryFormModal
        open={formOpen}
        initialCategory={editingCat}
        categories={categories}
        onClose={() => setFormOpen(false)}
        onSave={async (data) => {
          if (editingCat) {
            try {
              await updateCategory(editingCat.id, data);
              setFeedback(`Updated category "${data.name}" in the catalog. Name and description are persisted; hierarchy and status are not supported by the API.`);
            } catch (error) {
              setActionError(error instanceof Error ? error.message : "Unable to update category.");
            }
          } else {
            try {
              await addCategory(data);
              setFeedback(`Added category "${data.name}" to the catalog. Name and description are persisted; hierarchy and status are not supported by the API.`);
            } catch (error) {
              setActionError(error instanceof Error ? error.message : "Unable to create category.");
            }
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={`Delete ${archiveTarget?.name}?`}
        description={getArchiveWarning(archiveTarget)}
        confirmLabel="Delete Category"
        confirmTone="danger"
        onConfirm={() => {
          if (!archiveTarget) return;
          void archiveCategory(archiveTarget.id).then(
            () => setFeedback(`Deleted category "${archiveTarget.name}" from the catalog.`),
            (error: unknown) => setActionError(error instanceof Error ? error.message : "Unable to delete category."),
          );
        }}
        onClose={() => setArchiveTarget(null)}
      />
    </div>
  );
}
