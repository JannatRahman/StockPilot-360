"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { Boxes, Mail, MapPin, Phone, User } from "lucide-react";
import { useWarehouse } from "@/components/dashboards/warehouse-manager/WarehouseContext";
import {
  EmptyState,
  KpiCard,
  PageHeader,
  StatusBadge,
  formatNumber,
} from "@/components/dashboards/super-admin/ui";
import { useOrganization } from "@/hooks/use-organization";
import { LiveDataStatusStrip, useLiveApiQuery } from "@/components/shared/live-data-panel";

interface LiveWarehouseRecord { id: string; code: string; name: string; isActive: boolean }
interface LiveWarehouseBalance { warehouseId: string; quantity: string; reservedQuantity: string; availableQuantity: string }

export function WarehouseDetailsView({ warehouseId }: { warehouseId: string }) {
  const organization = useOrganization();
  const liveWarehouse = useLiveApiQuery<LiveWarehouseRecord>(organization.organizationId ? `/api/v1/warehouses/${encodeURIComponent(warehouseId)}?organizationId=${encodeURIComponent(organization.organizationId)}` : null);
  const liveBalances = useLiveApiQuery<{ items: LiveWarehouseBalance[] }>(organization.organizationId ? `/api/v1/inventory?organizationId=${encodeURIComponent(organization.organizationId)}&warehouseId=${encodeURIComponent(warehouseId)}&page=1&pageSize=100` : null);
  const {
    pendingPOs,
    transfers,
    fulfillments,
    stockCounts,
    activities,
  } = useWarehouse();

  const warehouse = liveWarehouse.data;

  const summary = useMemo(() => {
    const whBal = (liveBalances.data?.items ?? []).filter((b) => b.warehouseId === warehouseId);
    return {
      productCount: whBal.length,
      onHand: whBal.reduce((s, b) => s + Number(b.quantity), 0),
      reserved: whBal.reduce((s, b) => s + Number(b.reservedQuantity), 0),
      eligible: whBal.reduce((s, b) => s + Number(b.availableQuantity), 0),
    };
  }, [liveBalances.data?.items, warehouseId]);

  if (!organization.organizationId && !organization.loading) return <div className="space-y-4"><PageHeader title="Select an organization" backHref="/dashboard/warehouse-manager/warehouses" backLabel="Back to Warehouses" /><p className="rounded-xl border border-[#D5CEA3] bg-white p-4 text-sm text-slate-600">Warehouse details load after an organization is selected.</p></div>;
  if (organization.loading || liveWarehouse.loading) return <div className="space-y-4"><PageHeader title="Loading warehouse…" backHref="/dashboard/warehouse-manager/warehouses" backLabel="Back to Warehouses" /><LiveDataStatusStrip label="warehouse" loading error={null} /></div>;
  if (organization.error || liveWarehouse.error) return <div className="space-y-4"><PageHeader title="Warehouse unavailable" backHref="/dashboard/warehouse-manager/warehouses" backLabel="Back to Warehouses" /><LiveDataStatusStrip label="warehouse" loading={false} error={organization.error || liveWarehouse.error} onRefresh={() => { organization.refetch(); liveWarehouse.refetch(); liveBalances.refetch(); }} /></div>;

  if (!warehouse) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Warehouse Not Found"
          backHref="/dashboard/warehouse-manager/warehouses"
          backLabel="Back to Warehouses"
        />
        <EmptyState
          title="Warehouse not found"
          description={`No organization warehouse matched ID "${warehouseId}".`}
          action={
            <Link
              href="/dashboard/warehouse-manager/warehouses"
              className="rounded-lg bg-[#1A120B] px-4 py-2 text-xs font-medium text-white"
            >
              Return to Warehouses
            </Link>
          }
        />
      </div>
    );
  }

  const whReceiving = pendingPOs.filter(
    (p) => p.warehouseId === warehouseId && p.status !== "Received"
  );
  const whTransfers = transfers.filter(
    (t) =>
      t.sourceWarehouseId === warehouseId ||
      t.destinationWarehouseId === warehouseId
  );
  const whFulfillments = fulfillments.filter(
    (f) => f.warehouseId === warehouseId && f.status !== "Dispatched"
  );
  const whCounts = stockCounts.filter((c) => c.warehouseId === warehouseId);
  const whActivities = activities.filter((a) => a.warehouseId === warehouseId);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${warehouse.name} (${warehouse.code})`}
        description="Persistent organization warehouse record"
        backHref="/dashboard/warehouse-manager/warehouses"
        backLabel="Back to Warehouses"
        actions={<StatusBadge status={warehouse.isActive ? "active" : "suspended"} label={warehouse.isActive ? "Active" : "Inactive"} />}
      />

      {/* Contact & Stock Summary */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard title="On-Hand Stock" value={formatNumber(summary.onHand)} icon={Boxes} />
        <KpiCard title="Eligible Available" value={formatNumber(summary.eligible)} icon={Boxes} />
        <KpiCard title="Reserved Stock" value={formatNumber(summary.reserved)} icon={Boxes} />
        <KpiCard title="Storage Locations" value="Unavailable" icon={MapPin} />
      </section>

      <LiveDataStatusStrip label="warehouse inventory balances" loading={liveBalances.loading} error={liveBalances.error} empty={!liveBalances.loading && !liveBalances.error && (liveBalances.data?.items.length ?? 0) === 0} organizationName={organization.organization?.name} onRefresh={liveBalances.refetch} emptyMessage="No inventory balances are recorded for this warehouse." />

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <h2 className="mb-3 text-sm font-semibold text-[#1A120B]">
            Warehouse Overview
          </h2>
          <dl className="space-y-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-600">
              <User className="h-3.5 w-3.5 text-[#3C2A21]" />
              <span>Contact details are not provided by the warehouse API.</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <Mail className="h-3.5 w-3.5 text-[#3C2A21]" />
              <span>—</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <Phone className="h-3.5 w-3.5 text-[#3C2A21]" />
              <span>—</span>
            </div>
            <div className="border-t border-[#D5CEA3] pt-3 flex justify-between">
              <span className="text-slate-500">Damaged / Quarantined / Expired</span>
              <strong className="text-[#1A120B]">Not provided by inventory API</strong>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <h2 className="mb-3 text-sm font-semibold text-[#1A120B]">
            Demo operational queues (not live)
          </h2>
          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-500">Pending Receivings</dt>
              <dd className="font-semibold text-[#1A120B]">{whReceiving.length}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Active Transfers</dt>
              <dd className="font-semibold text-[#1A120B]">{whTransfers.length}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Pending Fulfillment Orders</dt>
              <dd className="font-semibold text-[#1A120B]">{whFulfillments.length}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Stock Count Sessions</dt>
              <dd className="font-semibold text-[#1A120B]">{whCounts.length}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <h2 className="mb-3 text-sm font-semibold text-[#1A120B]">
            Recent Warehouse Activity
          </h2>
          {whActivities.length === 0 ? (
            <p className="text-xs text-slate-500">No recent activity logged.</p>
          ) : (
            <div className="space-y-2">
              {whActivities.map((a) => (
                <div
                  key={a.id}
                  className="rounded-lg bg-[#FAF8F2] p-2.5 text-xs"
                >
                  <p className="font-medium text-[#1A120B]">{a.activity}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {a.performedBy} • {a.timestamp}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
