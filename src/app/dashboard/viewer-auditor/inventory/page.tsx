"use client";

import { useState } from "react";
import { useOrganization } from "@/hooks/use-organization";
import { useLiveApiQuery } from "@/components/shared/live-data-panel";

interface InventoryBalance {
  productId: string;
  sku: string;
  productName: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  quantity: string;
  reservedQuantity: string;
  availableQuantity: string;
  updatedAt: string;
}

const PAGE_SIZE = 25;

export default function AuditorInventoryPage() {
  const organization = useOrganization();
  const [page, setPage] = useState(1);
  const url = organization.organizationId
    ? `/api/v1/reports/inventory/balances?organizationId=${encodeURIComponent(organization.organizationId)}&page=${page}&pageSize=${PAGE_SIZE}`
    : null;
  const query = useLiveApiQuery<{ items: InventoryBalance[]; total: number; totalPages: number }>(url);
  const rows = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const totalPages = query.data?.totalPages ?? 0;
  const loading = organization.loading || query.loading;
  const error = organization.error || query.error;

  return (
    <main className="h-full overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header>
          <h1 className="text-2xl font-semibold">Inventory overview</h1>
          <p className="mt-1 text-sm text-default-500">Organization-scoped balances from the authorized inventory report API.</p>
        </header>
        <section aria-live="polite" className="overflow-hidden rounded-2xl border border-default-200 bg-background">
          {loading ? (
            <p className="p-5 text-sm text-default-500">Loading inventory balances…</p>
          ) : error ? (
            <div className="flex items-center justify-between gap-3 p-5 text-sm text-danger"><p>{error}</p><button type="button" className="rounded-lg border border-default-200 px-3 py-2" onClick={() => query.refetch()}>Retry</button></div>
          ) : rows.length === 0 ? (
            <p className="p-5 text-sm text-default-500">No inventory balances are available.</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-default-100 text-default-600">
                    <tr>
                      <th className="px-4 py-3 font-medium">Product</th>
                      <th className="px-4 py-3 font-medium">SKU</th>
                      <th className="px-4 py-3 font-medium">Warehouse</th>
                      <th className="px-4 py-3 text-right font-medium">Quantity</th>
                      <th className="px-4 py-3 text-right font-medium">Reserved</th>
                      <th className="px-4 py-3 text-right font-medium">Available</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-default-200">
                    {rows.map((row) => (
                      <tr key={`${row.productId}:${row.warehouseId}`}>
                        <td className="px-4 py-3">{row.productName}</td>
                        <td className="px-4 py-3">{row.sku}</td>
                        <td className="px-4 py-3">{row.warehouseName} ({row.warehouseCode})</td>
                        <td className="px-4 py-3 text-right tabular-nums">{row.quantity}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{row.reservedQuantity}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{row.availableQuantity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-default-200 p-4 text-sm">
                <span className="text-default-500">{total} balances · Page {page} of {Math.max(1, totalPages)}</span>
                <div className="flex gap-2">
                  <button className="rounded-lg border border-default-200 px-3 py-2 disabled:opacity-50" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)} type="button">Previous</button>
                  <button className="rounded-lg border border-default-200 px-3 py-2 disabled:opacity-50" disabled={page >= totalPages || loading} onClick={() => setPage((value) => value + 1)} type="button">Next</button>
                </div>
              </footer>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
