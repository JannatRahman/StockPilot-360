"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import type { CategoryStatus, ProductCategory } from "@/types/inventory-manager";

interface CategoryFormModalProps {
  open: boolean;
  initialCategory?: ProductCategory | null;
  categories: ProductCategory[];
  onClose: () => void;
  onSave: (data: Omit<ProductCategory, "id" | "createdAt">) => void;
}

function CategoryFormBody({
  initialCategory,
  categories,
  onClose,
  onSave,
}: Omit<CategoryFormModalProps, "open">) {
  const [name, setName] = useState(initialCategory?.name ?? "");
  const [description, setDescription] = useState(
    initialCategory?.description ?? ""
  );
  const [parentId, setParentId] = useState<string>(
    initialCategory?.parentId ?? ""
  );
  const [status, setStatus] = useState<CategoryStatus>(
    initialCategory?.status ?? "Active"
  );
  const [error, setError] = useState("");

  const availableParents = categories.filter(
    (c) => c.parentId === null && c.id !== initialCategory?.id
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Category name is required.");
      return;
    }
    onSave({
      name: name.trim(),
      description: description.trim(),
      parentId: parentId || null,
      status,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl border border-[#DBE2EF] bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#DBE2EF] pb-3">
          <h2 className="text-base font-semibold text-[#112D4E]">
            {initialCategory ? `Edit Category: ${initialCategory.name}` : "Add Category"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          {error ? <p className="text-rose-600">{error}</p> : null}
          <div>
            <label className="mb-1 block font-medium text-[#112D4E]">
              Category Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E]"
            />
          </div>

          <div>
            <label className="mb-1 block font-medium text-[#112D4E]">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-[#112D4E]">
                Parent Category
              </label>
              <select
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E]"
              >
                <option value="">None (Top-Level)</option>
                {availableParents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-[#112D4E]">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as CategoryStatus)}
                className="w-full rounded-lg border border-[#DBE2EF] px-3 py-2 text-sm text-[#112D4E]"
              >
                <option value="Active">Active</option>
                <option value="Archived">Archived</option>
              </select>
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2.5 border-t border-[#DBE2EF] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#DBE2EF] bg-white px-4 py-2 text-xs font-medium text-[#112D4E]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#112D4E] px-4 py-2 text-xs font-medium text-white hover:bg-[#3F72AF]"
          >
            {initialCategory ? "Save Changes" : "Create Category"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function CategoryFormModal({
  open,
  initialCategory,
  categories,
  onClose,
  onSave,
}: CategoryFormModalProps) {
  if (!open) return null;
  return (
    <CategoryFormBody
      key={initialCategory?.id ?? "new-cat"}
      initialCategory={initialCategory}
      categories={categories}
      onClose={onClose}
      onSave={onSave}
    />
  );
}
