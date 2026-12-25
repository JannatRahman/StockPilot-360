"use client";

import { useMemo, useState } from "react";
import { calculateFifoVsWac } from "@/components/modules/finance/calculations";
import {
  IconAlertTriangle,
  IconCalculator,
  IconLayers,
  IconPlus,
  IconRefresh,
  IconTrash,
} from "@/components/modules/finance/icons";
import { COGS_PRODUCT_PRESETS } from "@/components/modules/finance/mock-data";
import {
  ComparisonBar,
  EmptyState,
  FilterSelect,
  KpiCard,
  PageHeader,
  PanelCard,
  SearchInput,
  StatusBadge,
} from "@/components/modules/finance/ui";
import {
  formatBDT,
  formatBDTAuto,
  formatDateShort,
  formatNumber,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { ReceiptLayer } from "@/types/finance";

export function CogsCalculatorView() {
  const [selectedPresetId, setSelectedPresetId] = useState(
    COGS_PRODUCT_PRESETS[0].id,
  );
  const [layersByPreset, setLayersByPreset] = useState<
    Record<string, ReceiptLayer[]>
  >(() =>
    Object.fromEntries(
      COGS_PRODUCT_PRESETS.map((preset) => [
        preset.id,
        preset.layers.map((layer) => ({ ...layer })),
      ]),
    ),
  );
  const [issuedQty, setIssuedQty] = useState<number>(
    COGS_PRODUCT_PRESETS[0].defaultIssuedQty,
  );
  const [batchSearch, setBatchSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // New layer form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newBatchCode, setNewBatchCode] = useState("BATCH-2026-03C");
  const [newDate, setNewDate] = useState("2026-12-22");
  const [newSupplier, setNewSupplier] = useState("Padma Poly Industries");
  const [newWarehouse, setNewWarehouse] = useState("Dhaka Central (WH-DHK)");
  const [newQty, setNewQty] = useState<number>(50);
  const [newUnitCost, setNewUnitCost] = useState<number>(135);

  const activePreset =
    COGS_PRODUCT_PRESETS.find((p) => p.id === selectedPresetId) ??
    COGS_PRODUCT_PRESETS[0];

  const activeLayers = useMemo(
    () => layersByPreset[activePreset.id] ?? [],
    [layersByPreset, activePreset.id],
  );

  const result = useMemo(
    () => calculateFifoVsWac(activeLayers, issuedQty),
    [activeLayers, issuedQty],
  );

  const filteredBreakdown = useMemo(() => {
    const query = batchSearch.trim().toLowerCase();
    return result.breakdown.filter((row) => {
      const matchesStatus =
        statusFilter === "ALL" || row.status === statusFilter;
      const matchesQuery =
        query.length === 0 ||
        row.layer.batchCode.toLowerCase().includes(query) ||
        row.layer.supplier.toLowerCase().includes(query) ||
        row.layer.warehouse.toLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  }, [result.breakdown, batchSearch, statusFilter]);

  const handleSelectPreset = (presetId: string) => {
    const preset = COGS_PRODUCT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setIssuedQty(preset.defaultIssuedQty);
    setBatchSearch("");
    setStatusFilter("ALL");
  };

  const handleResetPreset = () => {
    setLayersByPreset((prev) => ({
      ...prev,
      [activePreset.id]: activePreset.layers.map((layer) => ({ ...layer })),
    }));
    setIssuedQty(activePreset.defaultIssuedQty);
    setBatchSearch("");
    setStatusFilter("ALL");
  };

  const handleUpdateLayer = (
    layerId: string,
    field: "quantity" | "unitCost",
    rawValue: string,
  ) => {
    const parsed = Number(rawValue);
    const safeValue = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    setLayersByPreset((prev) => ({
      ...prev,
      [activePreset.id]: (prev[activePreset.id] ?? []).map((layer) =>
        layer.id === layerId ? { ...layer, [field]: safeValue } : layer,
      ),
    }));
  };

  const handleDeleteLayer = (layerId: string) => {
    setLayersByPreset((prev) => ({
      ...prev,
      [activePreset.id]: (prev[activePreset.id] ?? []).filter(
        (layer) => layer.id !== layerId,
      ),
    }));
  };

  const handleAddLayer = (event: React.FormEvent) => {
    event.preventDefault();
    if (!newBatchCode.trim() || newQty <= 0 || newUnitCost < 0) return;

    const created: ReceiptLayer = {
      id: `layer-custom-${activePreset.id}-${activeLayers.length + 1}-${newQty}-${newUnitCost}`,
      batchCode: newBatchCode.trim(),
      receivedDate: newDate || "2026-12-24",
      supplier: newSupplier.trim() || "Custom Supplier",
      warehouse: newWarehouse.trim() || "Dhaka Central (WH-DHK)",
      quantity: Math.floor(newQty),
      unitCost: newUnitCost,
    };

    setLayersByPreset((prev) => ({
      ...prev,
      [activePreset.id]: [...(prev[activePreset.id] ?? []), created],
    }));

    setShowAddForm(false);
    setNewBatchCode(`BATCH-2026-0${activeLayers.length + 2}X`);
  };

  const quickPresets = useMemo(() => {
    const max = result.totalAvailableQty;
    const base = [50, 100, 150, 200];
    if (max > 200 && !base.includes(max)) {
      return [...base, max];
    }
    return base.filter((q) => q <= Math.max(max, 200));
  }, [result.totalAvailableQty]);

  const statusBadge = (status: "DEPLETED" | "PARTIAL" | "UNTOUCHED") => {
    if (status === "DEPLETED") {
      return <StatusBadge variant="danger">Depleted</StatusBadge>;
    }
    if (status === "PARTIAL") {
      return <StatusBadge variant="warning">Partial</StatusBadge>;
    }
    return <StatusBadge variant="success">Untouched</StatusBadge>;
  };

  const maxComparison = Math.max(
    result.fifoCogs,
    result.wacCogs,
    result.fifoEndingValue,
    result.wacEndingValue,
    1,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Cost Accounting Engine"
        title="FIFO vs WAC COGS Calculator"
        description="Simulate stock issuance against chronological receipt layers to compare Cost of Goods Sold, weighted average unit cost, and batch-wise FIFO consumption."
        actions={
          <>
            <button
              type="button"
              onClick={handleResetPreset}
              className="inline-flex items-center gap-2 rounded-xl border border-[#e5eae5] bg-white px-3.5 py-2.5 text-sm font-medium text-[#34453d] transition hover:bg-[#f2f5f1] dark:border-[#24352e] dark:bg-[#141f1b] dark:text-[#d5e2db] dark:hover:bg-[#192621]"
            >
              <IconRefresh className="size-4" />
              Reset Sample
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm((open) => !open)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#174d3b] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#103d2e] dark:bg-[#2f8c6a] dark:hover:bg-[#3ca37c]"
            >
              <IconPlus className="size-4" />
              Add Receipt Layer
            </button>
          </>
        }
      />

      {/* Product Preset & Issued Quantity Controls */}
      <PanelCard>
        <div className="grid gap-5 p-5 lg:grid-cols-[1.1fr_1fr] lg:items-end">
          <div className="space-y-2">
            <label
              htmlFor="cogs-product-preset"
              className="block text-xs font-semibold uppercase tracking-wide text-[#5a6962] dark:text-[#9db0a7]"
            >
              Select Product &amp; Receipt Profile
            </label>
            <select
              id="cogs-product-preset"
              value={selectedPresetId}
              onChange={(e) => handleSelectPreset(e.target.value)}
              className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3.5 py-2.5 text-sm font-medium text-[#17231f] focus:border-[#174d3b] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174d3b]/15 dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec] dark:focus:border-[#5cb88a]"
            >
              {COGS_PRODUCT_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.sku} — {preset.name} ({preset.category})
                </option>
              ))}
            </select>
            <p className="text-xs text-[#697870] dark:text-[#91a59b]">
              Total available stock:{" "}
              <strong className="text-[#17231f] dark:text-[#e8f0ec]">
                {formatNumber(result.totalAvailableQty)} {activePreset.unit}
              </strong>{" "}
              across {activeLayers.length} layers (Pool value:{" "}
              <strong className="text-[#17231f] dark:text-[#e8f0ec]">
                {formatBDT(result.totalAvailableValue)}
              </strong>
              )
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="issued-qty-input"
                className="text-xs font-semibold uppercase tracking-wide text-[#5a6962] dark:text-[#9db0a7]"
              >
                Issued Quantity ({activePreset.unit})
              </label>
              <span className="text-xs font-medium text-[#174d3b] dark:text-[#5cb88a]">
                Remaining: {formatNumber(result.remainingQty)} {activePreset.unit}
              </span>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                id="issued-qty-input"
                type="number"
                min={0}
                max={Math.max(result.totalAvailableQty, 1000)}
                step={1}
                value={issuedQty}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setIssuedQty(Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0);
                }}
                className="w-full rounded-xl border border-[#174d3b]/35 bg-white px-3.5 py-2 text-base font-semibold tabular-nums text-[#17231f] focus:border-[#174d3b] focus:outline-none focus:ring-2 focus:ring-[#174d3b]/20 dark:border-[#5cb88a]/40 dark:bg-[#192621] dark:text-[#e8f0ec] sm:w-32"
              />
              <input
                aria-label="Issued quantity slider"
                type="range"
                min={0}
                max={Math.max(result.totalAvailableQty, 1)}
                step={1}
                value={Math.min(issuedQty, Math.max(result.totalAvailableQty, 1))}
                onChange={(e) => setIssuedQty(Number(e.target.value))}
                className="w-full accent-[#174d3b] dark:accent-[#5cb88a]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] text-[#78867f] dark:text-[#788c83]">
                Quick issue:
              </span>
              {quickPresets.map((qty) => (
                <button
                  key={qty}
                  type="button"
                  onClick={() => setIssuedQty(qty)}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-xs font-medium tabular-nums transition",
                    issuedQty === qty
                      ? "border-[#174d3b] bg-[#174d3b] text-white dark:border-[#2f8c6a] dark:bg-[#2f8c6a]"
                      : "border-[#e5eae5] bg-[#fbfcfa] text-[#42554a] hover:bg-[#edf5ef] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#b2c2ba] dark:hover:bg-[#22342c]",
                  )}
                >
                  {qty}
                </button>
              ))}
            </div>
          </div>
        </div>

        {result.shortfallQty > 0 ? (
          <div className="mx-5 mb-5 flex items-start gap-2.5 rounded-xl border border-[#f0dfb8] bg-[#fef9ec] px-4 py-3 text-xs text-[#946209] dark:border-[#523f19] dark:bg-[#2c220e] dark:text-[#f2c46d]">
            <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
            <p>
              Requested quantity ({formatNumber(result.requestedQty)}) exceeds available receipt
              stock ({formatNumber(result.totalAvailableQty)}) by{" "}
              <strong>{formatNumber(result.shortfallQty)} {activePreset.unit}</strong>. Calculations
              below reflect the maximum issuable quantity of{" "}
              <strong>{formatNumber(result.issuedQty)} {activePreset.unit}</strong>.
            </p>
          </div>
        ) : null}
      </PanelCard>

      {/* Add Receipt Layer Collapsible Form */}
      {showAddForm ? (
        <PanelCard
          title="Add New Receipt Layer"
          subtitle="Layers are automatically ordered chronologically for FIFO consumption."
        >
          <form
            onSubmit={handleAddLayer}
            className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-6"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                Batch Code
              </label>
              <input
                type="text"
                required
                value={newBatchCode}
                onChange={(e) => setNewBatchCode(e.target.value)}
                className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm text-[#17231f] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                Received Date
              </label>
              <input
                type="date"
                required
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm text-[#17231f] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                Supplier
              </label>
              <input
                type="text"
                value={newSupplier}
                onChange={(e) => setNewSupplier(e.target.value)}
                className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm text-[#17231f] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                Quantity
              </label>
              <input
                type="number"
                min={1}
                required
                value={newQty}
                onChange={(e) => setNewQty(Math.max(1, Number(e.target.value)))}
                className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm tabular-nums text-[#17231f] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5a6962] dark:text-[#9db0a7]">
                Unit Cost (৳)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={newUnitCost}
                onChange={(e) =>
                  setNewUnitCost(Math.max(0, Number(e.target.value)))
                }
                className="w-full rounded-xl border border-[#e5eae5] bg-[#fbfcfa] px-3 py-2 text-sm tabular-nums text-[#17231f] dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec]"
              />
            </div>
            <div className="flex items-end gap-2">
              <button
                type="submit"
                className="flex-1 rounded-xl bg-[#174d3b] px-3 py-2 text-sm font-medium text-white hover:bg-[#103d2e] dark:bg-[#2f8c6a] dark:hover:bg-[#3ca37c]"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="rounded-xl border border-[#e5eae5] px-3 py-2 text-sm font-medium text-[#5a6962] hover:bg-[#f2f5f1] dark:border-[#24352e] dark:text-[#9db0a7] dark:hover:bg-[#192621]"
              >
                Cancel
              </button>
            </div>
            <input type="hidden" value={newWarehouse} onChange={(e) => setNewWarehouse(e.target.value)} />
          </form>
        </PanelCard>
      ) : null}

      {/* Summary KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="FIFO COGS"
          value={formatBDTAuto(result.fifoCogs)}
          sublabel={
            result.issuedQty > 0
              ? `Eff. avg ${formatBDTAuto(result.fifoAverageUnitCost)}/unit × ${result.issuedQty}`
              : "No units issued"
          }
          tone="primary"
          icon={<IconLayers className="size-4" />}
        />
        <KpiCard
          label="WAC Unit Cost"
          value={formatBDTAuto(result.wacUnitCost)}
          sublabel={`Pool ${formatBDTAuto(result.totalAvailableValue)} ÷ ${formatNumber(result.totalAvailableQty)} units`}
          tone="neutral"
          icon={<IconCalculator className="size-4" />}
        />
        <KpiCard
          label="WAC COGS"
          value={formatBDTAuto(result.wacCogs)}
          sublabel={`${result.issuedQty} units × ${formatBDTAuto(result.wacUnitCost)}`}
          tone="neutral"
          icon={<IconCalculator className="size-4" />}
        />
        <KpiCard
          label="COGS Variance (FIFO − WAC)"
          value={`${result.cogsVariance > 0 ? "+" : ""}${formatBDTAuto(result.cogsVariance)}`}
          sublabel={
            Math.abs(result.cogsVariance) < 0.01
              ? "Both methods match"
              : result.cogsVariance < 0
                ? `FIFO lower by ${formatBDTAuto(Math.abs(result.cogsVariance))}`
                : `FIFO higher by ${formatBDTAuto(result.cogsVariance)}`
          }
          tone={
            Math.abs(result.cogsVariance) < 0.01
              ? "neutral"
              : result.cogsVariance < 0
                ? "positive"
                : "warning"
          }
        />
      </section>

      {/* Formula & Visual Comparison */}
      <section className="grid gap-6 xl:grid-cols-2">
        <PanelCard
          title="Visual Method Comparison"
          subtitle="Cost of Goods Sold vs remaining ending inventory valuation"
        >
          <div className="space-y-5 p-5">
            <ComparisonBar
              label="Cost of Goods Sold (Issued)"
              sublabel={`${formatNumber(result.issuedQty)} ${activePreset.unit} issued`}
              primaryLabel="FIFO"
              primaryValue={result.fifoCogs}
              primaryText={formatBDTAuto(result.fifoCogs)}
              secondaryLabel="WAC"
              secondaryValue={result.wacCogs}
              secondaryText={formatBDTAuto(result.wacCogs)}
              maxValue={maxComparison}
            />
            <ComparisonBar
              label="Ending Inventory Valuation"
              sublabel={`${formatNumber(result.remainingQty)} ${activePreset.unit} remaining`}
              primaryLabel="FIFO"
              primaryValue={result.fifoEndingValue}
              primaryText={formatBDTAuto(result.fifoEndingValue)}
              secondaryLabel="WAC"
              secondaryValue={result.wacEndingValue}
              secondaryText={formatBDTAuto(result.wacEndingValue)}
              maxValue={maxComparison}
            />
          </div>
        </PanelCard>

        <PanelCard
          title="Step-by-Step Cost Formula"
          subtitle="Transparent reconciliation showing how each total is derived"
        >
          <div className="space-y-3 p-5 text-xs">
            <div className="rounded-xl border border-[#c8ddd2] bg-[#edf5ef]/70 p-3.5 dark:border-[#284d3e] dark:bg-[#173329]/70">
              <p className="font-semibold text-[#174d3b] dark:text-[#72cfa0]">
                FIFO Calculation
              </p>
              <p className="mt-1.5 font-mono leading-5 text-[#17231f] dark:text-[#e8f0ec]">
                {result.breakdown.some((b) => b.consumedQty > 0)
                  ? result.breakdown
                      .filter((b) => b.consumedQty > 0)
                      .map(
                        (b) =>
                          `(${b.consumedQty} × ${formatBDTAuto(b.layer.unitCost)})`,
                      )
                      .join(" + ") + ` = ${formatBDTAuto(result.fifoCogs)}`
                  : "0 units issued = ৳0"}
              </p>
            </div>

            <div className="rounded-xl border border-[#e5eae5] bg-[#fbfcfa] p-3.5 dark:border-[#24352e] dark:bg-[#192621]">
              <p className="font-semibold text-[#42554a] dark:text-[#b2c2ba]">
                WAC Calculation
              </p>
              <p className="mt-1.5 font-mono leading-5 text-[#17231f] dark:text-[#e8f0ec]">
                Unit Cost = {formatBDTAuto(result.totalAvailableValue)} ÷{" "}
                {result.totalAvailableQty} = {formatBDTAuto(result.wacUnitCost)}
                <br />
                COGS = {result.issuedQty} × {formatBDTAuto(result.wacUnitCost)}{" "}
                = {formatBDTAuto(result.wacCogs)}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#edf0ed] px-3.5 py-2.5 text-[#5a6962] dark:border-[#1d2c26] dark:text-[#9db0a7]">
              <span>Balance Check (COGS + Ending)</span>
              <span className="font-mono font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                {formatBDTAuto(result.fifoCogs + result.fifoEndingValue)} ={" "}
                {formatBDTAuto(result.totalAvailableValue)}
              </span>
            </div>
          </div>
        </PanelCard>
      </section>

      {/* Batch-wise FIFO Consumption Breakdown Table */}
      <PanelCard
        title="Batch-Wise FIFO Consumption Breakdown"
        subtitle="Edit receipt quantities or unit costs inline to test custom scenarios."
        actions={
          <>
            <SearchInput
              value={batchSearch}
              onChange={setBatchSearch}
              placeholder="Search batch, supplier..."
              ariaLabel="Search receipt batches"
              className="w-full sm:w-56"
            />
            <FilterSelect
              ariaLabel="Filter by consumption status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: "ALL", label: "All Statuses" },
                { value: "DEPLETED", label: "Depleted" },
                { value: "PARTIAL", label: "Partial" },
                { value: "UNTOUCHED", label: "Untouched" },
              ]}
            />
          </>
        }
      >
        {filteredBreakdown.length === 0 ? (
          <EmptyState
            title="No receipt layers match your filter"
            description="Try clearing the search query or add a new receipt layer to run FIFO vs WAC calculations."
            action={
              <button
                type="button"
                onClick={handleResetPreset}
                className="rounded-xl border border-[#174d3b] px-4 py-2 text-xs font-semibold text-[#174d3b] hover:bg-[#edf5ef] dark:border-[#5cb88a] dark:text-[#5cb88a] dark:hover:bg-[#173329]"
              >
                Restore sample layers
              </button>
            }
          />
        ) : (
          <>
            {/* Desktop / Tablet Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#edf0ed] bg-[#fbfcfa] text-[11px] font-semibold uppercase tracking-wider text-[#697870] dark:border-[#1d2c26] dark:bg-[#192621] dark:text-[#91a59b]">
                    <th className="px-5 py-3">Batch / Layer</th>
                    <th className="px-4 py-3">Received</th>
                    <th className="px-4 py-3 text-right">Layer Qty</th>
                    <th className="px-4 py-3 text-right">Unit Cost (৳)</th>
                    <th className="px-4 py-3 text-right">Consumed</th>
                    <th className="px-4 py-3 text-right">Remaining</th>
                    <th className="px-4 py-3 text-right">FIFO Cost</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26]">
                  {filteredBreakdown.map((row) => {
                    const pct =
                      row.layer.quantity > 0
                        ? Math.round((row.consumedQty / row.layer.quantity) * 100)
                        : 0;
                    return (
                      <tr
                        key={row.layer.id}
                        className="transition hover:bg-[#f7f8f5]/80 dark:hover:bg-[#192621]/60"
                      >
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                            {row.layer.batchCode}
                          </p>
                          <p className="text-xs text-[#697870] dark:text-[#91a59b]">
                            {row.layer.supplier}
                          </p>
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[#e5eae5] dark:bg-[#24352e]">
                              <div
                                className="h-full rounded-full bg-[#174d3b] transition-all dark:bg-[#5cb88a]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-medium tabular-nums text-[#697870] dark:text-[#91a59b]">
                              {pct}% used
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#5a6962] dark:text-[#9db0a7]">
                          <p>{formatDateShort(row.layer.receivedDate)}</p>
                          <p className="mt-0.5 text-[11px] text-[#78867f] dark:text-[#788c83]">
                            {row.layer.warehouse}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <input
                            aria-label={`Quantity for ${row.layer.batchCode}`}
                            type="number"
                            min={0}
                            value={row.layer.quantity}
                            onChange={(e) =>
                              handleUpdateLayer(
                                row.layer.id,
                                "quantity",
                                e.target.value,
                              )
                            }
                            className="w-20 rounded-lg border border-[#e5eae5] bg-white px-2 py-1 text-right text-sm tabular-nums text-[#17231f] focus:border-[#174d3b] focus:outline-none dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec]"
                          />
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <input
                            aria-label={`Unit cost for ${row.layer.batchCode}`}
                            type="number"
                            min={0}
                            step="0.01"
                            value={row.layer.unitCost}
                            onChange={(e) =>
                              handleUpdateLayer(
                                row.layer.id,
                                "unitCost",
                                e.target.value,
                              )
                            }
                            className="w-24 rounded-lg border border-[#e5eae5] bg-white px-2 py-1 text-right text-sm tabular-nums text-[#17231f] focus:border-[#174d3b] focus:outline-none dark:border-[#24352e] dark:bg-[#192621] dark:text-[#e8f0ec]"
                          />
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-[#174d3b] dark:text-[#5cb88a]">
                          {formatNumber(row.consumedQty)}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-[#5a6962] dark:text-[#9db0a7]">
                          {formatNumber(row.remainingQty)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-[#17231f] dark:text-[#e8f0ec]">
                          {formatBDTAuto(row.consumedCost)}
                        </td>
                        <td className="px-4 py-3.5">{statusBadge(row.status)}</td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteLayer(row.layer.id)}
                            aria-label={`Remove ${row.layer.batchCode}`}
                            className="inline-grid size-8 place-items-center rounded-lg text-[#78867f] transition hover:bg-[#fef1f0] hover:text-[#a6261c] dark:hover:bg-[#311614] dark:hover:text-[#f5978f]"
                          >
                            <IconTrash className="size-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[#e5eae5] bg-[#fbfcfa] text-sm font-semibold dark:border-[#24352e] dark:bg-[#192621]">
                    <td className="px-5 py-3" colSpan={2}>
                      Total ({filteredBreakdown.length} layers)
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatNumber(
                        filteredBreakdown.reduce(
                          (s, r) => s + r.layer.quantity,
                          0,
                        ),
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-[#697870] tabular-nums dark:text-[#91a59b]">
                      WAC {formatBDTAuto(result.wacUnitCost)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#174d3b] dark:text-[#5cb88a]">
                      {formatNumber(
                        filteredBreakdown.reduce((s, r) => s + r.consumedQty, 0),
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatNumber(
                        filteredBreakdown.reduce(
                          (s, r) => s + r.remainingQty,
                          0,
                        ),
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatBDTAuto(
                        filteredBreakdown.reduce(
                          (s, r) => s + r.consumedCost,
                          0,
                        ),
                      )}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y divide-[#edf0ed] dark:divide-[#1d2c26] md:hidden">
              {filteredBreakdown.map((row) => (
                <article key={row.layer.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#17231f] dark:text-[#e8f0ec]">
                        {row.layer.batchCode}
                      </p>
                      <p className="text-xs text-[#697870] dark:text-[#91a59b]">
                        {row.layer.supplier} · {formatDateShort(row.layer.receivedDate)}
                      </p>
                    </div>
                    {statusBadge(row.status)}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl bg-[#f7f8f5] p-2.5 dark:bg-[#192621]">
                      <span className="block text-[#697870] dark:text-[#91a59b]">
                        Qty × Cost
                      </span>
                      <span className="mt-0.5 block font-semibold tabular-nums text-[#17231f] dark:text-[#e8f0ec]">
                        {row.layer.quantity} @ {formatBDTAuto(row.layer.unitCost)}
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#edf5ef] p-2.5 dark:bg-[#173329]">
                      <span className="block text-[#436455] dark:text-[#9db0a7]">
                        FIFO Consumed Cost
                      </span>
                      <span className="mt-0.5 block font-semibold tabular-nums text-[#174d3b] dark:text-[#72cfa0]">
                        {formatBDTAuto(row.consumedCost)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#5a6962] dark:text-[#9db0a7]">
                    <span>
                      Consumed: <strong>{row.consumedQty}</strong> · Remaining:{" "}
                      <strong>{row.remainingQty}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteLayer(row.layer.id)}
                      className="text-xs font-medium text-[#a6261c] dark:text-[#f5978f]"
                    >
                      Remove
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </PanelCard>
    </div>
  );
}
