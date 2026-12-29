"use client";

import { useEffect, useState } from "react";

interface InventoryReportRow {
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

interface InventoryReportResponse {
  ok: boolean;
  data?: InventoryReportRow[];
  meta?: { page: number; totalPages: number; total: number };
  error?: { message?: string };
}

const PAGE_SIZE = 25;

export default function AuditorReportsPage() {
  const [rows, setRows] = useState<InventoryReportRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadReport() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `/api/v1/reports/inventory/balances?page=${page}&pageSize=${PAGE_SIZE}`,
          { cache: "no-store" },
        );
        const result = (await response.json()) as InventoryReportResponse;
        if (!response.ok || !result.ok || !result.data || !result.meta) {
          throw new Error(
            response.status === 401 || response.status === 403
              ? "You do not have permission to view inventory reports."
              : result.error?.message ?? "The inventory report could not be loaded.",
          );
        }
        if (active) {
          setRows(result.data);
          setTotal(result.meta.total);
          setTotalPages(result.meta.totalPages);
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "The inventory report could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadReport();
    return () => {
      active = false;
    };
  }, [page]);

  return (
    <main className="h-full overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header>
          <h1 className="text-2xl font-semibold">Inventory report</h1>
          <p className="mt-1 text-sm text-default-500">
            Organization-scoped balance records. Financial valuation is not available from this report.
          </p>
        </header>
        <section aria-live="polite" className="overflow-hidden rounded-2xl border border-default-200 bg-background">
          {loading ? (
            <p className="p-5 text-sm text-default-500">Loading inventory report…</p>
          ) : error ? (
            <p className="p-5 text-sm text-danger">{error}</p>
          ) : rows.length === 0 ? (
            <p className="p-5 text-sm text-default-500">No inventory report records are available.</p>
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
                <span className="text-default-500">{total} report rows · Page {page} of {Math.max(1, totalPages)}</span>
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
