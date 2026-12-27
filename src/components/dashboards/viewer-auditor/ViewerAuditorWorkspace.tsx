"use client";

import {useMemo, useState} from "react";
import {Download, Search, ShieldAlert, ChevronLeft, ChevronRight, X} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {useViewerAuditor} from "./ViewerAuditorContext";
import {
  auditLogs,
  customers,
  financialSummary,
  monthlyFinancialTrends,
  movements,
  organization,
  profitabilityRecords,
  products,
  recordsForPage,
  salesRecords,
  stockCountResults,
  suppliers,
  viewerProfile,
  type ViewerRecord,
} from "./data";
import type {ViewerAuditorPermissionProfile} from "./permissions";

type WorkspacePage =
  | "activity"
  | "audit-logs"
  | "inventory"
  | "warehouses"
  | "procurement"
  | "sales"
  | "financial-reports"
  | "reports"
  | "profile";

type Column = {key: string; label: string};

const pageInfo: Record<WorkspacePage, {title: string; description: string}> = {
  activity: {
    title: "Organizational activity",
    description: "Review historical operational activity across permitted modules.",
  },
  "audit-logs": {
    title: "Audit logs",
    description: "Inspect immutable demonstration events and recorded before-and-after values.",
  },
  inventory: {
    title: "Inventory overview",
    description: "Monitor product balances, stock health, and recorded movements.",
  },
  warehouses: {
    title: "Warehouse monitoring",
    description: "Review warehouse capacity, inventory distribution, and activity history.",
  },
  procurement: {
    title: "Procurement overview",
    description: "Review requisitions, purchase orders, receipts, and returns as read-only records.",
  },
  sales: {
    title: "Sales overview",
    description: "Monitor customer orders, fulfillment progress, and recorded returns.",
  },
  "financial-reports": {
    title: "Financial reports",
    description: "Financial information is shown only for the selected demonstration permission profile.",
  },
  reports: {
    title: "Organizational reports",
    description: "Browse permitted report summaries and export the currently displayed records.",
  },
  profile: {
    title: "My profile",
    description: "Read-only account and organization information.",
  },
};

const surfaceClass =
  "rounded-2xl border border-[#D5CEA3]/70 bg-[#FAF8F2] shadow-sm dark:border-[#4A382C] dark:bg-[#241A14]";
const mutedClass = "text-[#6E5D53] dark:text-[#BDB5AA]";
const headingClass = "text-[#1A120B] dark:text-[#F8F5ED]";
const fieldClass =
  "min-h-10 rounded-xl border border-[#D5CEA3] bg-white px-3 py-2 text-sm text-[#1A120B] outline-none transition focus:border-[#3C2A21] focus:ring-2 focus:ring-[#3C2A21]/10 dark:border-[#4A382C] dark:bg-[#2B2019] dark:text-[#F8F5ED] dark:focus:border-[#D5CEA3]";
const chartTooltipStyle = {
  backgroundColor: "var(--sp-surface-elevated)",
  border: "1px solid var(--sp-border)",
  borderRadius: 12,
  color: "var(--foreground)",
  fontSize: 12,
};

function formatDate(value: string | undefined) {
  if (!value) return "—";
  const parsed = new Date(`${value.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en", {month: "short", day: "numeric", year: "numeric"}).format(parsed);
}

function formatValue(value: string | number | undefined) {
  if (value === undefined || value === "") return "—";
  if (typeof value === "number") return value.toLocaleString();
  return value;
}

function formatRecordValue(record: ViewerRecord, key: string) {
  const value = record[key];
  if (typeof value === "number" && ["amount", "revenue", "value"].includes(key)) {
    return `BDT ${value.toLocaleString()}`;
  }
  if (key === "capacity" && typeof value === "number") return `${value}%`;
  return formatValue(value);
}

function getColumns(page: WorkspacePage, canViewMoney: boolean, canViewContacts: boolean): Column[] {
  switch (page) {
    case "inventory":
      return [
        {key: "name", label: "Product"},
        {key: "sku", label: "SKU"},
        {key: "type", label: "Category"},
        {key: "warehouse", label: "Warehouse"},
        {key: "available", label: "Available"},
        {key: "reserved", label: "Reserved"},
        {key: "total", label: "Total units"},
        {key: "reorderLevel", label: "Reorder level"},
        {key: "status", label: "Stock status"},
        {key: "date", label: "Last updated"},
      ];
    case "warehouses":
      return [
        {key: "name", label: "Warehouse"},
        {key: "code", label: "Code"},
        {key: "location", label: "Location"},
        {key: "products", label: "Products"},
        {key: "stockUnits", label: "Stock units"},
        {key: "capacity", label: "Capacity"},
        {key: "lowStockItems", label: "Low stock"},
        {key: "status", label: "Status"},
      ];
    case "procurement":
      return [
        {key: "id", label: "Reference"},
        {key: "type", label: "Record type"},
        {key: "supplier", label: "Supplier"},
        {key: "product", label: "Requested items"},
        {key: "warehouse", label: "Warehouse"},
        {key: "purchaseOrder", label: "Purchase order"},
        {key: "department", label: "Department"},
        {key: "requestedBy", label: "Requested / created by"},
        {key: "total", label: "Requested / received quantity"},
        ...(canViewMoney ? [{key: "amount", label: "Amount"}] : []),
        {key: "orderDate", label: "Order date"},
        {key: "expectedDate", label: "Expected date"},
        ...(canViewContacts ? [{key: "contact", label: "Contact"}] : []),
        {key: "status", label: "Status"},
      ];
    case "sales":
      return [
        {key: "id", label: "Reference"},
        {key: "type", label: "Record type"},
        {key: "customer", label: "Customer"},
        {key: "warehouse", label: "Warehouse"},
        {key: "orderDate", label: "Order date"},
        {key: "quantity", label: "Quantity"},
        {key: "originalOrder", label: "Original order"},
        {key: "fulfilledQuantity", label: "Fulfilled"},
        {key: "outstandingQuantity", label: "Outstanding"},
        {key: "fulfillment", label: "Fulfillment"},
        ...(canViewMoney ? [{key: "revenue", label: "Revenue"}] : []),
        ...(canViewContacts ? [{key: "contact", label: "Contact"}] : []),
        {key: "status", label: "Status"},
      ];
    case "activity":
      return [
        {key: "id", label: "Reference"},
        {key: "type", label: "Activity"},
        {key: "product", label: "Product"},
        {key: "quantity", label: "Quantity"},
        {key: "source", label: "Source"},
        {key: "destination", label: "Destination"},
        {key: "performedBy", label: "Performed by"},
        {key: "date", label: "Date"},
        {key: "status", label: "Status"},
      ];
    case "audit-logs":
      return [
        {key: "id", label: "Log ID"},
        {key: "user", label: "User"},
        {key: "role", label: "Role"},
        {key: "action", label: "Action"},
        {key: "module", label: "Module"},
        {key: "description", label: "Description"},
        {key: "ipAddress", label: "IP address"},
        {key: "severity", label: "Severity"},
        {key: "date", label: "Timestamp"},
        {key: "status", label: "Status"},
      ];
    case "reports":
      return [
        {key: "id", label: "Report ID"},
        {key: "type", label: "Report"},
        {key: "category", label: "Category"},
        {key: "description", label: "Description"},
        {key: "period", label: "Period"},
        {key: "date", label: "Updated"},
        {key: "status", label: "Availability"},
      ];
    case "financial-reports":
      return [
        {key: "id", label: "Reference"},
        {key: "type", label: "Report"},
        {key: "product", label: "Product"},
        {key: "warehouse", label: "Warehouse"},
        {key: "supplier", label: "Supplier"},
        {key: "order", label: "Order"},
        {key: "invoice", label: "Invoice"},
        {key: "quantity", label: "Quantity"},
        {key: "value", label: "Value"},
        {key: "date", label: "Date"},
        {key: "status", label: "Status"},
      ];
    default:
      return [];
  }
}

function includesDate(record: ViewerRecord, start: string, end: string) {
  const date = String(record.date ?? "").slice(0, 10);
  return (!start || date >= start) && (!end || date <= end);
}

function Badge({children}: {children: string}) {
  const style =
    children === "High" || children === "Critical" || children === "Failed"
      ? "bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300"
      : children === "Medium" || children.toLowerCase().includes("low stock") || children === "Overdue"
        ? "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-300"
        : children === "Healthy" || children === "Active" || children === "Completed" || children === "Success" || children === "Verified"
          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
          : "bg-[#E5E5CB] text-[#3C2A21] dark:bg-[#3C2A21] dark:text-[#E5E5CB]";
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${style}`}>{children}</span>;
}

function Panel({children, className = ""}: {children: React.ReactNode; className?: string}) {
  return <section className={`${surfaceClass} ${className}`}>{children}</section>;
}

function PermissionNotice({children = "This information is restricted by the selected demonstration permissions."}: {children?: string}) {
  return (
    <Panel className="flex items-start gap-3 p-5">
      <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#8A735D] dark:text-[#D5CEA3]" />
      <div>
        <h2 className={`font-semibold ${headingClass}`}>Restricted access</h2>
        <p className={`mt-1 text-sm ${mutedClass}`}>{children}</p>
      </div>
    </Panel>
  );
}

function DetailsDialog({record, onClose}: {record: ViewerRecord; onClose: () => void}) {
  const changes = [
    {label: "Previous value", value: record.previousValue},
    {label: "Updated value", value: record.updatedValue},
  ];
  const hasComparison = changes.some((item) => item.value !== undefined);
  const excludedKeys = new Set(["previousValue", "updatedValue"]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A120B]/55 p-4" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        aria-labelledby="record-detail-title"
        aria-modal="true"
        className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D5CEA3]/70 bg-[#FAF8F2] p-5 shadow-2xl dark:border-[#4A382C] dark:bg-[#241A14]"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className={`text-xs font-semibold uppercase tracking-wide ${mutedClass}`}>Read-only record</p>
            <h2 className={`mt-1 text-xl font-semibold ${headingClass}`} id="record-detail-title">{String(record.id)}</h2>
          </div>
          <button aria-label="Close record details" className="rounded-lg p-2 hover:bg-[#E5E5CB] dark:hover:bg-[#33261E]" onClick={onClose} type="button">
            <X className="h-4 w-4" />
          </button>
        </div>
        <dl className="mt-5 grid gap-3 sm:grid-cols-2">
          {Object.entries(record).filter(([key, value]) => value !== undefined && !excludedKeys.has(key)).map(([key, value]) => (
            <div className="rounded-xl border border-[#D5CEA3]/60 p-3 dark:border-[#4A382C]" key={key}>
              <dt className={`text-xs capitalize ${mutedClass}`}>{key.replace(/([A-Z])/g, " $1")}</dt>
              <dd className={`mt-1 break-words text-sm font-medium ${headingClass}`}>{typeof value === "number" && ["amount", "revenue", "value"].includes(key) ? `BDT ${value.toLocaleString()}` : formatValue(value)}</dd>
            </div>
          ))}
        </dl>
        {hasComparison ? (
          <div className="mt-5">
            <h3 className={`text-sm font-semibold ${headingClass}`}>Recorded value comparison</h3>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {changes.map((item) => (
                <div className="rounded-xl border border-[#D5CEA3]/60 p-3 dark:border-[#4A382C]" key={item.label}>
                  <p className={`text-xs ${mutedClass}`}>{item.label}</p>
                  <p className={`mt-1 text-sm font-medium ${headingClass}`}>{item.value ?? "Not recorded"}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
        <p className={`mt-5 text-xs ${mutedClass}`}>Historical demonstration record. Details cannot be changed here.</p>
      </section>
    </div>
  );
}

function exportCsv(rows: ViewerRecord[], columns: Column[], fileName: string) {
  const quote = (value: string | number | undefined) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const csv = [
    columns.map((column) => quote(column.label)).join(","),
    ...rows.map((row) => columns.map((column) => quote(row[column.key])).join(",")),
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], {type: "text/csv;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export function ViewerAuditorWorkspace({page}: {page: WorkspacePage}) {
  const {profile, permissions, setProfile} = useViewerAuditor();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [supplier, setSupplier] = useState("");
  const [fulfillment, setFulfillment] = useState("");
  const [role, setRole] = useState("");
  const [severity, setSeverity] = useState("");
  const [warehouse, setWarehouse] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortKey, setSortKey] = useState("date");
  const [sortAscending, setSortAscending] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedRecord, setSelectedRecord] = useState<ViewerRecord | null>(null);
  const pageSize = 6;
  const info = pageInfo[page];
  const records = useMemo(() => recordsForPage(page, permissions), [page, permissions]);
  const displayRecords = useMemo(() => {
    let visible = records;
    if (page === "inventory") visible = visible.filter((record) => record.sku !== undefined);
    if (page === "warehouses") visible = visible.filter((record) => record.code !== undefined);
    if (!permissions.canViewWarehouses) {
      visible = visible.map((record) => ({...record, warehouse: undefined}));
    }
    return visible;
  }, [page, permissions.canViewWarehouses, records]);
  const columns = useMemo(
    () => getColumns(
      page,
      page === "procurement" ? permissions.canViewPurchaseCosts : permissions.canViewGrossProfit,
      page === "procurement"
        ? permissions.canViewSuppliers && permissions.canViewSupplierContacts
        : permissions.canViewCustomers && permissions.canViewCustomerContacts,
    ).filter((column) => permissions.canViewWarehouses || column.key !== "warehouse"),
    [page, permissions],
  );

  const filteredRecords = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return displayRecords.filter((record) => {
      const searchable = Object.values(record)
        .filter((value) => value !== undefined)
        .join(" ")
        .toLocaleLowerCase();
      const matchesQuery = !normalizedQuery || searchable.includes(normalizedQuery);
      const matchesStatus = !status || record.status === status;
      const recordType = String(record.category ?? record.module ?? record.type ?? "");
      const matchesType = !type || recordType === type;
      const matchesSupplier = !supplier || record.supplier === supplier;
      const matchesFulfillment = !fulfillment || record.fulfillment === fulfillment;
      const matchesRole = !role || record.role === role;
      const matchesSeverity = !severity || record.severity === severity;
      const locations = [record.warehouse, record.source, record.destination].filter(Boolean);
      const matchesWarehouse = !warehouse || locations.includes(warehouse);
      return (
        matchesQuery &&
        matchesStatus &&
        matchesType &&
        matchesSupplier &&
        matchesFulfillment &&
        matchesRole &&
        matchesSeverity &&
        matchesWarehouse &&
        includesDate(record, dateFrom, dateTo)
      );
    }).sort((left, right) => {
      const leftValue = left[sortKey];
      const rightValue = right[sortKey];
      const comparison = typeof leftValue === "number" && typeof rightValue === "number"
        ? leftValue - rightValue
        : String(leftValue ?? "").localeCompare(String(rightValue ?? ""), undefined, {numeric: true});
      return sortAscending ? comparison : -comparison;
    });
  }, [displayRecords, query, status, type, supplier, fulfillment, role, severity, warehouse, dateFrom, dateTo, sortKey, sortAscending]);

  const pageCount = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const safePage = Math.min(currentPage, pageCount);
  const visibleRecords = filteredRecords.slice((safePage - 1) * pageSize, safePage * pageSize);
  const typeOptions = [...new Set(displayRecords.map((record) => String(record.category ?? record.module ?? record.type ?? "")).filter(Boolean))].sort();
  const statusOptions = [...new Set(displayRecords.map((record) => String(record.status ?? "")).filter(Boolean))].sort();
  const roleOptions = [...new Set(displayRecords.map((record) => String(record.role ?? "")).filter(Boolean))].sort();
  const severityOptions = [...new Set(displayRecords.map((record) => String(record.severity ?? "")).filter(Boolean))].sort();
  const warehouseOptions = [...new Set(displayRecords.flatMap((record) => [record.warehouse, record.source, record.destination].filter((value): value is string => typeof value === "string" && value !== "—")))].sort();
  const supplierOptions = [...new Set(displayRecords.map((record) => record.supplier).filter((value): value is string => typeof value === "string" && value !== "—"))].sort();
  const fulfillmentOptions = [...new Set(displayRecords.map((record) => record.fulfillment).filter((value): value is string => typeof value === "string" && value !== "—"))].sort();

  const moduleAllowed =
    (page === "inventory" && permissions.canViewInventory) ||
    (page === "warehouses" && permissions.canViewWarehouses) ||
    (page === "procurement" && permissions.canViewProcurement) ||
    (page === "sales" && permissions.canViewSales) ||
    (page === "audit-logs" && permissions.canViewAuditLogs) ||
    !["inventory", "warehouses", "procurement", "sales", "audit-logs"].includes(page);

  if (page === "profile") {
    return (
      <main className="h-full overflow-y-auto bg-[#E5E5CB]/35 px-4 py-6 dark:bg-[#1A120B] sm:px-6 lg:px-8">
        <div className="mx-auto max-w-5xl">
          <PageHeading title={info.title} description={info.description} />
          <Panel className="mt-6 overflow-hidden">
            <div className="border-b border-[#D5CEA3]/60 bg-[#E5E5CB]/45 p-6 dark:border-[#4A382C] dark:bg-[#33261E]/50">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#3C2A21] text-xl font-semibold text-[#FAF8F2] dark:bg-[#D5CEA3] dark:text-[#1A120B]">MR</div>
              <h2 className={`mt-4 text-xl font-semibold ${headingClass}`}>{viewerProfile.name}</h2>
              <p className={`mt-1 text-sm ${mutedClass}`}>{viewerProfile.role} · {viewerProfile.organization}</p>
            </div>
            <dl className="grid gap-4 p-6 sm:grid-cols-2">
              {[
                ["Email", viewerProfile.email],
                ["Role", viewerProfile.role],
                ["Organization", viewerProfile.organization],
                ["Account status", viewerProfile.status],
                ["Joined", formatDate(viewerProfile.joinedDate)],
                ["Contact", viewerProfile.phone],
                ["Organization location", organization.location],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className={`text-xs ${mutedClass}`}>{label}</dt>
                  <dd className={`mt-1 text-sm font-medium ${headingClass}`}>{value}</dd>
                </div>
              ))}
            </dl>
            <div className="border-t border-[#D5CEA3]/60 px-6 py-4 text-xs dark:border-[#4A382C]">
              <span className={mutedClass}>Profile changes are managed through the account owner.</span>
            </div>
          </Panel>
        </div>
      </main>
    );
  }

  if (!moduleAllowed) {
    return (
      <main className="h-full overflow-y-auto bg-[#E5E5CB]/35 px-4 py-6 dark:bg-[#1A120B] sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <PageHeading title={info.title} description={info.description} />
          <div className="mt-6"><PermissionNotice /></div>
        </div>
      </main>
    );
  }

  if (page === "financial-reports") {
    return (
      <main className="h-full overflow-y-auto bg-[#E5E5CB]/35 px-4 py-6 dark:bg-[#1A120B] sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <PageHeading title={info.title} description={info.description} />
          <Panel className="mt-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className={`text-sm font-semibold ${headingClass}`}>Mock permission profile</p>
              <p className={`mt-1 text-xs ${mutedClass}`}>Frontend demonstration only; this setting does not enforce real security.</p>
            </div>
            <select
              aria-label="Select mock financial permissions"
              className={fieldClass}
              onChange={(event) => setProfile(event.target.value as ViewerAuditorPermissionProfile)}
              value={profile}
            >
              <option value="operationsOnly">Operations only — financial data restricted</option>
              <option value="financeReview">Finance review — financial data permitted</option>
            </select>
          </Panel>
          <FinancialSections />
          {records.length > 0 ? (
            <WorkspaceTable
              columns={columns}
              page={page}
              setCurrentPage={setCurrentPage}
              setSelectedRecord={setSelectedRecord}
              filteredRecords={filteredRecords}
              onSort={(key) => {
                setSortAscending((current) => key === sortKey ? !current : false);
                setSortKey(key);
              }}
              sortKey={sortKey}
              sortAscending={sortAscending}
              visibleRecords={visibleRecords}
              safePage={safePage}
              pageCount={pageCount}
            />
          ) : null}
        </div>
        {selectedRecord ? <DetailsDialog record={selectedRecord} onClose={() => setSelectedRecord(null)} /> : null}
      </main>
    );
  }

  return (
    <main className="h-full overflow-y-auto bg-[#E5E5CB]/35 px-4 py-6 dark:bg-[#1A120B] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeading title={info.title} description={info.description} />
        {page === "audit-logs" ? <AuditSummary /> : null}
        {page === "inventory" ? <InventorySummary permissions={permissions} /> : null}
        {page === "sales" ? <SalesSummary permissions={permissions} /> : null}
        {page === "procurement" && permissions.canViewSuppliers ? (
          <ReadOnlyDirectory
            title="Suppliers"
            records={suppliers.map((record) => ({
              ...record,
              ...(permissions.canViewSupplierContacts ? {} : {contact: undefined}),
            }))}
            contactAllowed={permissions.canViewSupplierContacts}
          />
        ) : null}
        {page === "sales" && permissions.canViewCustomers ? (
          <ReadOnlyDirectory
            title="Customers"
            records={customers.map((record) => ({
              ...record,
              ...(permissions.canViewCustomerContacts ? {} : {contact: undefined}),
            }))}
            contactAllowed={permissions.canViewCustomerContacts}
          />
        ) : null}
        <Panel className="mt-6 p-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="relative sm:col-span-2">
              <span className="sr-only">Search {info.title.toLowerCase()}</span>
              <Search className="absolute left-3 top-3 h-4 w-4 text-[#8A735D] dark:text-[#BDB5AA]" />
              <input
                className={`${fieldClass} w-full pl-9`}
                onChange={(event) => {setQuery(event.target.value); setCurrentPage(1);}}
                placeholder="Search records…"
                value={query}
              />
            </label>
              {page === "procurement" && supplierOptions.length > 0 ? (
                <select aria-label="Filter by supplier" className={fieldClass} onChange={(event) => {setSupplier(event.target.value); setCurrentPage(1);}} value={supplier}>
                  <option value="">All suppliers</option>
                  {supplierOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              ) : null}
              {page === "sales" && fulfillmentOptions.length > 0 ? (
                <select aria-label="Filter by fulfillment status" className={fieldClass} onChange={(event) => {setFulfillment(event.target.value); setCurrentPage(1);}} value={fulfillment}>
                  <option value="">All fulfillment states</option>
                  {fulfillmentOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              ) : null}
              {typeOptions.length > 0 ? (
              <select aria-label={page === "audit-logs" ? "Filter by module" : page === "reports" ? "Filter by report category" : "Filter by record type"} className={fieldClass} onChange={(event) => {setType(event.target.value); setCurrentPage(1);}} value={type}>
                <option value="">All {page === "audit-logs" ? "modules" : page === "reports" ? "categories" : "record types"}</option>
                {typeOptions.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            ) : null}
            {statusOptions.length > 0 ? (
              <select aria-label="Filter by status" className={fieldClass} onChange={(event) => {setStatus(event.target.value); setCurrentPage(1);}} value={status}>
                <option value="">All statuses</option>
                {statusOptions.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            ) : null}
            {warehouseOptions.length > 0 ? (
              <select aria-label="Filter by warehouse" className={fieldClass} onChange={(event) => {setWarehouse(event.target.value); setCurrentPage(1);}} value={warehouse}>
                <option value="">All warehouses</option>
                {warehouseOptions.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            ) : null}
            {roleOptions.length > 0 ? (
              <select aria-label="Filter by role" className={fieldClass} onChange={(event) => {setRole(event.target.value); setCurrentPage(1);}} value={role}>
                <option value="">All roles</option>
                {roleOptions.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            ) : null}
            {severityOptions.length > 0 ? (
              <select aria-label="Filter by severity" className={fieldClass} onChange={(event) => {setSeverity(event.target.value); setCurrentPage(1);}} value={severity}>
                <option value="">All severities</option>
                {severityOptions.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            ) : null}
            <label>
              <span className="sr-only">From date</span>
              <input aria-label="From date" className={`${fieldClass} w-full`} onChange={(event) => {setDateFrom(event.target.value); setCurrentPage(1);}} type="date" value={dateFrom} />
            </label>
            <label>
              <span className="sr-only">To date</span>
              <input aria-label="To date" className={`${fieldClass} w-full`} onChange={(event) => {setDateTo(event.target.value); setCurrentPage(1);}} type="date" value={dateTo} />
            </label>
          </div>
        </Panel>

        {!displayRecords.length ? (
          <div className="mt-5"><PermissionNotice /></div>
        ) : (
          <WorkspaceTable
            columns={columns}
            page={page}
            setCurrentPage={setCurrentPage}
            setSelectedRecord={setSelectedRecord}
            filteredRecords={filteredRecords}
            onSort={(key) => {
              setSortAscending((current) => key === sortKey ? !current : false);
              setSortKey(key);
            }}
            sortKey={sortKey}
            sortAscending={sortAscending}
            visibleRecords={visibleRecords}
            safePage={safePage}
            pageCount={pageCount}
          />
        )}
        {((page === "inventory" && permissions.canViewInventory) || (page === "warehouses" && permissions.canViewWarehouses)) ? (
          <MovementHistory page={page} permissions={permissions} />
        ) : null}
        {page === "reports" ? (
          <div className="mt-4 flex justify-end">
            <button
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#3C2A21] px-4 py-2 text-sm font-medium text-[#FAF8F2] transition hover:bg-[#4D372B] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#D5CEA3] dark:text-[#1A120B]"
              disabled={!filteredRecords.length}
              onClick={() => exportCsv(filteredRecords, columns, "viewer-auditor-permitted-reports.csv")}
              type="button"
            >
              <Download className="h-4 w-4" />
              Export filtered CSV
            </button>
          </div>
        ) : null}
      </div>
      {selectedRecord ? <DetailsDialog record={selectedRecord} onClose={() => setSelectedRecord(null)} /> : null}
    </main>
  );
}

function PageHeading({title, description}: {title: string; description: string}) {
  return (
    <header>
      <p className={`text-xs font-semibold uppercase tracking-[0.16em] ${mutedClass}`}>{organization.name}</p>
      <h1 className={`mt-2 text-2xl font-semibold tracking-tight sm:text-3xl ${headingClass}`}>{title}</h1>
      <p className={`mt-2 max-w-3xl text-sm ${mutedClass}`}>{description}</p>
    </header>
  );
}

function ReadOnlyDirectory({
  title,
  records,
  contactAllowed,
}: {
  title: string;
  records: ViewerRecord[];
  contactAllowed: boolean;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<ViewerRecord | null>(null);
  const filtered = records.filter((record) =>
    Object.values(record).filter((value) => value !== undefined).join(" ").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  const columns = [
    {key: "id", label: "Record ID"},
    {key: "name", label: "Name"},
    ...(title === "Suppliers" ? [{key: "code", label: "Supplier code"}] : []),
    {key: title === "Suppliers" ? "purchaseOrders" : "totalOrders", label: "Total orders"},
    ...(contactAllowed ? [{key: "contact", label: "Contact"}] : []),
    {key: "status", label: "Status"},
  ];
  return (
    <Panel className="mt-5 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5CEA3]/60 px-4 py-3 dark:border-[#4A382C]">
        <div>
          <h2 className={`text-sm font-semibold ${headingClass}`}>{title}</h2>
          <p className={`mt-1 text-xs ${mutedClass}`}>{title} details are read-only; contact details follow mock permissions.</p>
        </div>
        <label className="relative w-full sm:max-w-xs">
          <span className="sr-only">Search {title.toLowerCase()}</span>
          <Search className="absolute left-3 top-3 h-4 w-4 text-[#8A735D] dark:text-[#BDB5AA]" />
          <input aria-label={`Search ${title.toLowerCase()}`} className={`${fieldClass} w-full pl-9`} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${title.toLowerCase()}…`} value={query} />
        </label>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-[#6E5D53] dark:text-[#BDB5AA]">
            <tr>{columns.map((column) => <th className="whitespace-nowrap px-4 py-3" key={column.key}>{column.label}</th>)}<th className="px-4 py-3">Details</th></tr>
          </thead>
          <tbody className="divide-y divide-[#D5CEA3]/50 dark:divide-[#4A382C]">
            {filtered.map((record) => <tr className="text-[#3C2A21] dark:text-[#E5E5CB]" key={record.id}>
              {columns.map((column) => <td className="whitespace-nowrap px-4 py-3" key={column.key}>{column.key === "status" ? <Badge>{String(record.status)}</Badge> : formatValue(record[column.key])}</td>)}
              <td className="px-4 py-3"><button className="rounded-lg border border-[#D5CEA3] px-3 py-1.5 text-xs dark:border-[#4A382C]" onClick={() => setSelected(record)} type="button">View details</button></td>
            </tr>)}
            {!filtered.length ? <tr><td className={`px-4 py-6 text-center ${mutedClass}`} colSpan={columns.length + 1}>No records match the search.</td></tr> : null}
          </tbody>
        </table>
      </div>
      {selected ? <DetailsDialog record={selected} onClose={() => setSelected(null)} /> : null}
    </Panel>
  );
}

function InventorySummary({
  permissions,
}: {
  permissions: ReturnType<typeof useViewerAuditor>["permissions"];
}) {
  const lowStockProducts = products.filter((product) => product.status === "Low stock");
  const availableUnits = products.reduce((total, product) => total + Number(product.available), 0);
  const reservedUnits = products.reduce((total, product) => total + Number(product.reserved), 0);
  return (
    <div className="mt-5 grid gap-4 xl:grid-cols-[1.2fr_1fr]">
      <div className="grid gap-3 sm:grid-cols-3">
        <Panel className="p-4"><p className={`text-xs ${mutedClass}`}>Product SKUs</p><p className={`mt-2 text-xl font-semibold ${headingClass}`}>{products.length}</p></Panel>
        <Panel className="p-4"><p className={`text-xs ${mutedClass}`}>Available units</p><p className={`mt-2 text-xl font-semibold ${headingClass}`}>{availableUnits.toLocaleString()}</p></Panel>
        <Panel className="p-4"><p className={`text-xs ${mutedClass}`}>Reserved units</p><p className={`mt-2 text-xl font-semibold ${headingClass}`}>{reservedUnits.toLocaleString()}</p></Panel>
      </div>
      <Panel className="p-4">
        <h2 className={`text-sm font-semibold ${headingClass}`}>Low-stock items</h2>
        <div className="mt-3 space-y-2">
          {lowStockProducts.map((product) => (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#D5CEA3]/55 px-3 py-2 dark:border-[#4A382C]" key={product.id}>
              <div className="min-w-0">
                <p className={`truncate text-sm font-medium ${headingClass}`}>{product.name}</p>
                <p className={`mt-0.5 text-xs ${mutedClass}`}>{product.sku}{permissions.canViewWarehouses ? ` · ${product.warehouse}` : ""}</p>
              </div>
              <p className="whitespace-nowrap text-xs font-semibold text-amber-800 dark:text-amber-300">{product.available} / {product.reorderLevel} min</p>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function SalesSummary({
  permissions,
}: {
  permissions: ReturnType<typeof useViewerAuditor>["permissions"];
}) {
  const orders = salesRecords.filter((record) => record.type === "Sales order");
  const summaries = [
    ["Total sales orders", orders.length],
    ["Pending", orders.filter((record) => record.status === "Pending").length],
    ["Confirmed", orders.filter((record) => record.status === "Confirmed").length],
    ["Processing", orders.filter((record) => record.status === "Processing").length],
    ["Partially fulfilled", orders.filter((record) => record.status === "Partially fulfilled").length],
    ["Dispatched", orders.filter((record) => record.status === "Dispatched").length],
    ["Cancelled", orders.filter((record) => record.status === "Cancelled").length],
    ["Returned", salesRecords.filter((record) => record.type === "Sales return").length],
  ];
  const revenue = orders.reduce((total, record) => total + Number(record.revenue ?? 0), 0);
  return (
    <section className="mt-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {summaries.map(([label, value]) => <Panel className="p-4" key={label}><p className={`text-xs ${mutedClass}`}>{label}</p><p className={`mt-2 text-xl font-semibold ${headingClass}`}>{value}</p></Panel>)}
        {permissions.canViewGrossProfit ? <Panel className="p-4"><p className={`text-xs ${mutedClass}`}>Order revenue</p><p className={`mt-2 text-xl font-semibold ${headingClass}`}>BDT {revenue.toLocaleString()}</p></Panel> : null}
      </div>
    </section>
  );
}

function WorkspaceTable({
  columns,
  page,
  setCurrentPage,
  setSelectedRecord,
  filteredRecords,
  onSort,
  sortKey,
  sortAscending,
  visibleRecords,
  safePage,
  pageCount,
}: {
  columns: Column[];
  page: WorkspacePage;
  setCurrentPage: (page: number) => void;
  setSelectedRecord: (record: ViewerRecord | null) => void;
  filteredRecords: ViewerRecord[];
  onSort: (key: string) => void;
  sortKey: string;
  sortAscending: boolean;
  visibleRecords: ViewerRecord[];
  safePage: number;
  pageCount: number;
}) {
  return (
    <Panel className="mt-5 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5CEA3]/60 px-4 py-3 dark:border-[#4A382C]">
        <div>
          <h2 className={`text-sm font-semibold ${headingClass}`}>{pageInfo[page].title} records</h2>
          <p className={`mt-0.5 text-xs ${mutedClass}`}>{filteredRecords.length} matching read-only records</p>
        </div>
        <span className={`text-xs ${mutedClass}`}>Select a row to inspect the recorded details</span>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="bg-[#E5E5CB]/45 text-xs uppercase tracking-wide text-[#6E5D53] dark:bg-[#33261E]/60 dark:text-[#BDB5AA]">
            <tr>
              {columns.map((column) => (
                <th className="whitespace-nowrap px-4 py-3 font-semibold" key={column.key} scope="col">
                  <button className="inline-flex items-center gap-1.5 hover:text-[#1A120B] dark:hover:text-[#F8F5ED]" onClick={() => onSort(column.key)} type="button">
                    {column.label}
                    <span aria-hidden="true" className={sortKey === column.key ? "opacity-100" : "opacity-40"}>{sortKey === column.key ? (sortAscending ? "↑" : "↓") : "↕"}</span>
                  </button>
                </th>
              ))}
              <th className="px-4 py-3 font-semibold" scope="col">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D5CEA3]/50 dark:divide-[#4A382C]">
            {visibleRecords.map((record) => (
              <tr className="text-[#3C2A21] transition-colors hover:bg-[#E5E5CB]/35 dark:text-[#E5E5CB] dark:hover:bg-[#33261E]/55" key={record.id}>
                {columns.map((column) => (
                  <td className="max-w-[22rem] px-4 py-3 align-top" key={column.key}>
                    {column.key === "status" || column.key === "severity"
                      ? <Badge>{String(record[column.key] ?? "Not recorded")}</Badge>
                      : <span className={column.key === "description" ? "block min-w-48 whitespace-normal text-xs leading-5" : "whitespace-nowrap"}>{column.key.toLowerCase().includes("date") || column.key === "date" ? formatDate(String(record[column.key] ?? "")) : formatRecordValue(record, column.key)}</span>}
                  </td>
                ))}
                <td className="whitespace-nowrap px-4 py-3">
                  <button className="rounded-lg border border-[#D5CEA3] px-3 py-1.5 text-xs font-medium text-[#3C2A21] transition-colors hover:bg-[#E5E5CB] dark:border-[#4A382C] dark:text-[#E5E5CB] dark:hover:bg-[#33261E]" onClick={() => setSelectedRecord(record)} type="button">View details</button>
                </td>
              </tr>
            ))}
            {!visibleRecords.length ? (
              <tr><td className={`px-4 py-10 text-center ${mutedClass}`} colSpan={columns.length + 1}>No records match the current filters.</td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-[#D5CEA3]/60 px-4 py-3 dark:border-[#4A382C]">
        <p className={`text-xs ${mutedClass}`}>Page {safePage} of {pageCount}</p>
        <div className="flex gap-2">
          <button aria-label="Previous page" className="rounded-lg border border-[#D5CEA3] p-2 disabled:opacity-40 dark:border-[#4A382C]" disabled={safePage <= 1} onClick={() => setCurrentPage(safePage - 1)} type="button"><ChevronLeft className="h-4 w-4" /></button>
          <button aria-label="Next page" className="rounded-lg border border-[#D5CEA3] p-2 disabled:opacity-40 dark:border-[#4A382C]" disabled={safePage >= pageCount} onClick={() => setCurrentPage(safePage + 1)} type="button"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
    </Panel>
  );
}

function MovementHistory({page, permissions}: {page: "inventory" | "warehouses"; permissions: ReturnType<typeof useViewerAuditor>["permissions"]}) {
  const [query, setQuery] = useState("");
  const [movementType, setMovementType] = useState("");
  const [movementStatus, setMovementStatus] = useState("");
  const [location, setLocation] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortKey, setSortKey] = useState("date");
  const [ascending, setAscending] = useState(false);
  const [pageNumber, setPageNumber] = useState(1);
  const [selectedRecord, setSelectedRecord] = useState<ViewerRecord | null>(null);
  const pageSize = 4;
  const movementRows = useMemo(
    () => (page === "warehouses" ? [...movements, ...stockCountResults] : movements).map((record) =>
        permissions.canViewWarehouses ? record : {...record, source: undefined, destination: undefined},
      ),
    [page, permissions.canViewWarehouses],
  );
  const rows = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return movementRows.filter((record) => {
      const locations = [record.source, record.destination].filter(Boolean);
      return (
        (!normalizedQuery || Object.values(record).filter(Boolean).join(" ").toLocaleLowerCase().includes(normalizedQuery)) &&
        (!movementType || record.type === movementType) &&
        (!movementStatus || record.status === movementStatus) &&
        (!location || locations.includes(location)) &&
        includesDate(record, dateFrom, dateTo)
      );
    }).sort((left, right) => {
      const leftValue = left[sortKey];
      const rightValue = right[sortKey];
      const result = typeof leftValue === "number" && typeof rightValue === "number"
        ? leftValue - rightValue
        : String(leftValue ?? "").localeCompare(String(rightValue ?? ""), undefined, {numeric: true});
      return ascending ? result : -result;
    });
  }, [movementRows, query, movementType, movementStatus, location, dateFrom, dateTo, sortKey, ascending]);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(pageNumber, pageCount);
  const visible = rows.slice((safePage - 1) * pageSize, safePage * pageSize);
  const types = [...new Set(movementRows.map((record) => String(record.type)))].sort();
  const statuses = [...new Set(movementRows.map((record) => String(record.status)))].sort();
  const locations = [...new Set(movementRows.flatMap((record) => [record.source, record.destination].filter((value): value is string => typeof value === "string" && value !== "—")))].sort();
  const columns = [
    {key: "id", label: "Reference"},
    {key: "type", label: "Movement"},
    {key: "product", label: "Product"},
    {key: "quantity", label: "Quantity"},
    ...(permissions.canViewWarehouses ? [{key: "source", label: "Source"}, {key: "destination", label: "Destination"}] : []),
    {key: "performedBy", label: "Performed by"},
    {key: "date", label: "Date"},
    {key: "status", label: "Status"},
  ];
  return (
    <section className="mt-8">
      <div className="mb-3">
        <h2 className={`text-lg font-semibold ${headingClass}`}>{page === "inventory" ? "Stock movement history" : "Warehouse activity history"}</h2>
        <p className={`mt-1 text-sm ${mutedClass}`}>Recorded receipts, dispatches, transfers, adjustments, and returns.</p>
      </div>
      <div className={`${surfaceClass} mb-3 grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4`}>
        <label className="relative sm:col-span-2">
          <span className="sr-only">Search movement history</span>
          <Search className="absolute left-3 top-3 h-4 w-4 text-[#8A735D] dark:text-[#BDB5AA]" />
          <input aria-label="Search movement history" className={`${fieldClass} w-full pl-9`} onChange={(event) => {setQuery(event.target.value); setPageNumber(1);}} placeholder="Search movement history…" value={query} />
        </label>
        <select aria-label="Filter movement type" className={fieldClass} onChange={(event) => {setMovementType(event.target.value); setPageNumber(1);}} value={movementType}>
          <option value="">All movement types</option>
          {types.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
        <select aria-label="Filter movement status" className={fieldClass} onChange={(event) => {setMovementStatus(event.target.value); setPageNumber(1);}} value={movementStatus}>
          <option value="">All statuses</option>
          {statuses.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
        <select aria-label="Filter movement location" className={fieldClass} onChange={(event) => {setLocation(event.target.value); setPageNumber(1);}} value={location}>
          <option value="">All locations</option>
          {locations.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
        <input aria-label="Movement date from" className={fieldClass} onChange={(event) => {setDateFrom(event.target.value); setPageNumber(1);}} type="date" value={dateFrom} />
        <input aria-label="Movement date to" className={fieldClass} onChange={(event) => {setDateTo(event.target.value); setPageNumber(1);}} type="date" value={dateTo} />
      </div>
      <div className="overflow-x-auto">
        <table className={`${surfaceClass} min-w-full border-collapse text-left text-sm`}>
          <thead className="text-xs uppercase tracking-wide text-[#6E5D53] dark:text-[#BDB5AA]">
            <tr>{columns.map((column) => <th className="whitespace-nowrap px-4 py-3" key={column.key}><button className="inline-flex items-center gap-1 hover:text-[#1A120B] dark:hover:text-[#F8F5ED]" onClick={() => {setAscending((current) => column.key === sortKey ? !current : false); setSortKey(column.key);}} type="button">{column.label}<span aria-hidden="true">{sortKey === column.key ? (ascending ? "↑" : "↓") : "↕"}</span></button></th>)}<th className="px-4 py-3">Details</th></tr>
          </thead>
          <tbody className="divide-y divide-[#D5CEA3]/50 dark:divide-[#4A382C]">
            {visible.map((record) => <tr className="text-[#3C2A21] dark:text-[#E5E5CB]" key={record.id}>
              {columns.map((column) => <td className="whitespace-nowrap px-4 py-3" key={`${record.id}-${column.key}`}>{column.key === "date" ? formatDate(String(record[column.key] ?? "")) : formatValue(record[column.key])}</td>)}
              <td className="px-4 py-3"><button className="rounded-lg border border-[#D5CEA3] px-3 py-1.5 text-xs font-medium dark:border-[#4A382C]" onClick={() => setSelectedRecord(record)} type="button">View</button></td>
            </tr>)}
            {!visible.length ? <tr><td className={`px-4 py-8 text-center ${mutedClass}`} colSpan={columns.length + 1}>No movement records match the current filters.</td></tr> : null}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center justify-between">
        <span className={`text-xs ${mutedClass}`}>{rows.length} records · page {safePage} of {pageCount}</span>
        <div className="flex gap-2">
          <button aria-label="Previous movement history page" className="rounded-lg border border-[#D5CEA3] p-2 disabled:opacity-40 dark:border-[#4A382C]" disabled={safePage <= 1} onClick={() => setPageNumber(safePage - 1)} type="button"><ChevronLeft className="h-4 w-4" /></button>
          <button aria-label="Next movement history page" className="rounded-lg border border-[#D5CEA3] p-2 disabled:opacity-40 dark:border-[#4A382C]" disabled={safePage >= pageCount} onClick={() => setPageNumber(safePage + 1)} type="button"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      {selectedRecord ? <DetailsDialog record={selectedRecord} onClose={() => setSelectedRecord(null)} /> : null}
      {!permissions.canViewInventory || !permissions.canViewWarehouses ? <p className={`mt-2 text-xs ${mutedClass}`}>Movement history reflects only permitted operational records.</p> : null}
    </section>
  );
}

function AuditSummary() {
  const today = new Date().toISOString().slice(0, 10);
  const counts = [
    ["Events", auditLogs.length],
    ["Today's activity", auditLogs.filter((item) => item.date === today).length],
    ["Inventory events", auditLogs.filter((item) => item.module === "Inventory").length],
    ["Procurement events", auditLogs.filter((item) => item.module === "Procurement").length],
    ["Sales events", auditLogs.filter((item) => item.module === "Sales").length],
    ["Failed activities", auditLogs.filter((item) => item.status === "Failed").length],
  ];
  return (
    <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {counts.map(([label, value]) => <Panel className="p-4" key={label}><p className={`text-xs ${mutedClass}`}>{label}</p>      <p className={`mt-2 text-xl font-semibold ${headingClass}`}>{value}</p></Panel>)}
    </div>
  );
}

function FinancialSections() {
  const {permissions} = useViewerAuditor();
  const revenue = permissions.canViewGrossProfit ? financialSummary.revenue : 0;
  const cogs = permissions.canViewCOGS ? financialSummary.cogs : 0;
  const grossProfit = revenue - cogs;
  const grossMargin = revenue > 0 ? (grossProfit / revenue) * 100 : 0;
  const metrics: {label: string; value: string; allowed: boolean}[] = [
    {label: "Inventory valuation", value: `BDT ${financialSummary.inventoryValuation.toLocaleString()}`, allowed: permissions.canViewInventoryValuation},
    {label: "Purchase costs", value: `BDT ${financialSummary.purchaseCosts.toLocaleString()}`, allowed: permissions.canViewPurchaseCosts},
    {label: "Cost of goods sold", value: `BDT ${financialSummary.cogs.toLocaleString()}`, allowed: permissions.canViewCOGS},
    {label: "Revenue", value: `BDT ${revenue.toLocaleString()}`, allowed: permissions.canViewGrossProfit},
    {label: "Gross profit", value: `BDT ${grossProfit.toLocaleString()}`, allowed: permissions.canViewGrossProfit && permissions.canViewCOGS},
    {label: "Gross profit margin", value: `${grossMargin.toFixed(1)}%`, allowed: permissions.canViewGrossProfit && permissions.canViewCOGS},
    {label: "Outstanding supplier payables", value: `BDT ${financialSummary.supplierPayables.toLocaleString()}`, allowed: permissions.canViewSupplierPayables},
  ];
  const allowedMetrics = metrics.filter((item) => item.allowed);
  const trendSeries = [
    ...(permissions.canViewPurchaseCosts ? [{key: "purchaseCosts", label: "Purchase costs", color: "#8A735D"}] : []),
    ...(permissions.canViewCOGS ? [{key: "cogs", label: "COGS", color: "#B46A55"}] : []),
    ...(permissions.canViewGrossProfit && permissions.canViewCOGS
      ? [{key: "revenue", label: "Revenue", color: "#6F8B74"}, {key: "grossProfit", label: "Gross profit", color: "#3C2A21"}]
      : []),
  ];
  const trendData = monthlyFinancialTrends.map((item) => ({
    ...item,
    grossProfit: item.revenue - item.cogs,
  }));
  if (!allowedMetrics.length) {
    return <div className="mt-5"><PermissionNotice /></div>;
  }
  return (
    <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {allowedMetrics.map((item) => <Panel className="p-4" key={item.label}><p className={`text-xs ${mutedClass}`}>{item.label}</p><p className={`mt-2 text-xl font-semibold ${headingClass}`}>{item.value}</p></Panel>)}
      {trendSeries.length ? (
        <Panel className="p-5 sm:col-span-2">
          <h2 className={`font-semibold ${headingClass}`}>Monthly financial trends</h2>
          <p className={`mt-1 text-xs ${mutedClass}`}>Only measures available to the selected profile are plotted.</p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer height="100%" width="100%">
              <BarChart data={trendData} margin={{top: 5, right: 12, left: -12, bottom: 0}}>
                <CartesianGrid stroke="var(--sp-border)" strokeDasharray="3 3" />
                <XAxis dataKey="month" tick={{fill: "var(--sp-text-muted)", fontSize: 11}} />
                <YAxis tick={{fill: "var(--sp-text-muted)", fontSize: 11}} />
                <Tooltip contentStyle={chartTooltipStyle} formatter={(value) => [`BDT ${Number(value).toLocaleString()}`, ""]} />
                <Legend />
                {trendSeries.map((series) => <Bar dataKey={series.key} name={series.label} fill={series.color} key={series.key} radius={[4, 4, 0, 0]} />)}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      ) : null}
      {permissions.canViewInventoryValuation ? (
        <Panel className="p-5 sm:col-span-2">
          <h2 className={`font-semibold ${headingClass}`}>Inventory valuation methods</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <MetricPair label="FIFO valuation" value={`BDT ${financialSummary.fifoValuation.toLocaleString()}`} />
            <MetricPair label="Weighted average" value={`BDT ${financialSummary.weightedAverageValuation.toLocaleString()}`} />
          </div>
        </Panel>
      ) : null}
      {permissions.canViewInventoryValuation ? (
        <Panel className="p-5 sm:col-span-2">
          <h2 className={`font-semibold ${headingClass}`}>Warehouse inventory valuation</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {financialSummary.warehouseValuations.map((item) => (
              <MetricPair key={item.warehouse} label={item.warehouse} value={`BDT ${item.value.toLocaleString()}`} />
            ))}
          </div>
        </Panel>
      ) : null}
      {permissions.canViewSupplierPayables ? (
        <Panel className="p-5 sm:col-span-2">
          <h2 className={`font-semibold ${headingClass}`}>Supplier invoice status</h2>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <MetricPair label="Paid" value={`BDT ${financialSummary.paidInvoices.toLocaleString()}`} />
            <MetricPair label="Unpaid" value={`BDT ${financialSummary.unpaidInvoices.toLocaleString()}`} />
            <MetricPair label="Partially paid" value={`BDT ${financialSummary.partiallyPaidInvoices.toLocaleString()}`} />
            <MetricPair label="Overdue" value={`BDT ${financialSummary.overdueInvoices.toLocaleString()}`} />
          </div>
        </Panel>
      ) : null}
      {permissions.canViewGrossProfit && permissions.canViewCOGS ? (
        <Panel className="overflow-hidden p-5 sm:col-span-2">
          <h2 className={`font-semibold ${headingClass}`}>Product profitability</h2>
          <p className={`mt-1 text-xs ${mutedClass}`}>Gross profit is revenue less cost of goods sold; it is not net profit.</p>
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className={`text-xs uppercase ${mutedClass}`}><tr>{["Product", "Revenue", "COGS", "Gross profit", "Gross margin"].map((label) => <th className="whitespace-nowrap px-3 py-2" key={label}>{label}</th>)}</tr></thead>
              <tbody className="divide-y divide-[#D5CEA3]/50 dark:divide-[#4A382C]">
                {profitabilityRecords.map((record) => {
                  const grossProfit = record.revenue - record.cogs;
                  const margin = record.revenue > 0 ? (grossProfit / record.revenue) * 100 : 0;
                  return <tr className="text-[#3C2A21] dark:text-[#E5E5CB]" key={record.product}><td className="px-3 py-2.5">{record.product}</td><td className="whitespace-nowrap px-3 py-2.5">BDT {record.revenue.toLocaleString()}</td><td className="whitespace-nowrap px-3 py-2.5">BDT {record.cogs.toLocaleString()}</td><td className="whitespace-nowrap px-3 py-2.5">BDT {grossProfit.toLocaleString()}</td><td className="px-3 py-2.5">{margin.toFixed(1)}%</td></tr>;
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}
    </div>
  );
}

function MetricPair({label, value}: {label: string; value: string}) {
  return <div><p className={`text-xs ${mutedClass}`}>{label}</p><p className={`mt-1 text-sm font-semibold ${headingClass}`}>{value}</p></div>;
}
