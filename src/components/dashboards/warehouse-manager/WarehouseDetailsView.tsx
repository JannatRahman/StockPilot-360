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
import { calculateEligibleAvailableStock } from "@/lib/inventory-manager/calculations";

export function WarehouseDetailsView({ warehouseId }: { warehouseId: string }) {
  const {
    warehouses,
    locations,
    balances,
    pendingPOs,
    transfers,
    fulfillments,
    stockCounts,
    activities,
  } = useWarehouse();

  const warehouse = warehouses.find((w) => w.id === warehouseId);

  const summary = useMemo(() => {
    const whBal = balances.filter((b) => b.warehouseId === warehouseId);
    return {
      productCount: whBal.length,
      onHand: whBal.reduce((s, b) => s + b.onHandQty, 0),
      reserved: whBal.reduce((s, b) => s + b.reservedQty, 0),
      eligible: whBal.reduce(
        (s, b) => s + calculateEligibleAvailableStock(b),
        0
      ),
      damaged: whBal.reduce((s, b) => s + b.damagedQty, 0),
      quarantined: whBal.reduce((s, b) => s + b.quarantinedQty, 0),
      expired: whBal.reduce((s, b) => s + b.expiredQty, 0),
      locationsCount: locations.filter((l) => l.warehouseId === warehouseId)
        .length,
    };
  }, [balances, locations, warehouseId]);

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
          description={`No assigned warehouse matched ID "${warehouseId}".`}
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
        description={warehouse.address}
        backHref="/dashboard/warehouse-manager/warehouses"
        backLabel="Back to Warehouses"
        actions={<StatusBadge status="active" label={warehouse.status} />}
      />

      {/* Contact & Stock Summary */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard title="On-Hand Stock" value={formatNumber(summary.onHand)} icon={Boxes} />
        <KpiCard title="Eligible Available" value={formatNumber(summary.eligible)} icon={Boxes} />
        <KpiCard title="Reserved Stock" value={formatNumber(summary.reserved)} icon={Boxes} />
        <KpiCard title="Storage Locations" value={summary.locationsCount} icon={MapPin} />
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <h2 className="mb-3 text-sm font-semibold text-[#1A120B]">
            Warehouse Overview
          </h2>
          <dl className="space-y-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-600">
              <User className="h-3.5 w-3.5 text-[#3C2A21]" />
              <span>{warehouse.contactPerson}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <Mail className="h-3.5 w-3.5 text-[#3C2A21]" />
              <span>{warehouse.email}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <Phone className="h-3.5 w-3.5 text-[#3C2A21]" />
              <span>{warehouse.phone}</span>
            </div>
            <div className="border-t border-[#D5CEA3] pt-3 flex justify-between">
              <span className="text-slate-500">Damaged / Quarantined / Expired</span>
              <strong className="text-[#1A120B]">
                {summary.damaged} / {summary.quarantined} / {summary.expired}
              </strong>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-[#D5CEA3] bg-white p-5 shadow-xs">
          <h2 className="mb-3 text-sm font-semibold text-[#1A120B]">
            Operational Queues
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
