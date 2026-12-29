"use client";

import React from "react";
import { Building2, ClipboardList, FileText, PackageCheck } from "lucide-react";
import { KpiCard } from "@/components/dashboards/super-admin/ui";
import {
  LiveDataStatusStrip,
  useLiveApiQuery,
} from "@/components/shared/live-data-panel";
import { useOrganization } from "@/hooks/use-organization";

interface PaginatedCountResponse {
  total: number;
}

export function ProcurementLivePanel() {
  const org = useOrganization();
  const q = org.organizationId
    ? `organizationId=${encodeURIComponent(org.organizationId)}&page=1&pageSize=1`
    : null;

  const suppliers = useLiveApiQuery<PaginatedCountResponse>(
    q ? `/api/v1/suppliers?${q}` : null,
  );
  const pos = useLiveApiQuery<PaginatedCountResponse>(
    q ? `/api/v1/purchase-orders?${q}` : null,
  );
  const grns = useLiveApiQuery<PaginatedCountResponse>(
    q ? `/api/v1/goods-received-notes?${q}` : null,
  );
  const invoices = useLiveApiQuery<PaginatedCountResponse>(
    q ? `/api/v1/supplier-invoices?${q}` : null,
  );

  const loading =
    org.loading ||
    suppliers.loading ||
    pos.loading ||
    grns.loading ||
    invoices.loading;
  const error =
    org.error || suppliers.error || pos.error || grns.error || invoices.error;
  const totalRecords =
    (suppliers.data?.total ?? 0) +
    (pos.data?.total ?? 0) +
    (grns.data?.total ?? 0) +
    (invoices.data?.total ?? 0);

  return (
    <section className="space-y-3">
      <LiveDataStatusStrip
        label="Procurement & Payables"
        loading={loading}
        error={error}
        empty={!loading && !error && totalRecords === 0}
        organizationName={org.organization?.name}
        onRefresh={() => {
          org.refetch();
          suppliers.refetch();
          pos.refetch();
          grns.refetch();
          invoices.refetch();
        }}
        emptyMessage="Live PostgreSQL connected — add suppliers, purchase orders, or GRNs to see live procurement metrics."
      />
      {!loading && !error && totalRecords > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            title="Live Suppliers"
            value={String(suppliers.data?.total ?? 0)}
            icon={Building2}
            subtitle="Organization vendors"
          />
          <KpiCard
            title="Purchase Orders"
            value={String(pos.data?.total ?? 0)}
            icon={ClipboardList}
            subtitle="Tracked POs"
          />
          <KpiCard
            title="Goods Received Notes"
            value={String(grns.data?.total ?? 0)}
            icon={PackageCheck}
            subtitle="Receipt records"
          />
          <KpiCard
            title="Supplier Invoices"
            value={String(invoices.data?.total ?? 0)}
            icon={FileText}
            subtitle="Matched & billed"
          />
        </div>
      )}
    </section>
  );
}
