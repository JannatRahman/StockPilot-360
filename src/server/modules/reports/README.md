# Reporting contracts and architecture

This document defines the reporting contracts and architecture. Phase 5D-3 implements the inventory report subset listed below; sales, procurement, finance, and analytics remain future work. The frontend's local sample records are not report data sources.

## API surface

Keep report reads under `/api/v1/reports`. Route handlers should be thin adapters that authenticate, authorize, validate query parameters, call reusable server-side services, and return the standard API envelope.

| Endpoint | Purpose | Access | Status |
| --- | --- | --- | --- |
| `GET /api/v1/reports/inventory/balances` | Current quantity, reserved quantity, and available quantity by product and warehouse | `REPORT_READ` + `INVENTORY_READ` | Implemented in 5D-3 |
| `GET /api/v1/reports/inventory/products` | Product-wise sums of quantity, reserved quantity, and available quantity | `REPORT_READ` + `INVENTORY_READ` | Implemented in 5D-3 |
| `GET /api/v1/reports/inventory/warehouses` | Warehouse-wise sums of quantity, reserved quantity, and available quantity | `REPORT_READ` + `INVENTORY_READ` | Implemented in 5D-3 |
| `GET /api/v1/reports/inventory/movements` | Filtered stock movement detail | `REPORT_READ` + `INVENTORY_READ` | Implemented in 5D-3 |
| `GET /api/v1/reports/inventory/movements/summary` | Exact inbound, outbound, net quantity, and movement count for a date range | `REPORT_READ` + `INVENTORY_READ` | Implemented in 5D-3 |
| `GET /api/v1/reports/sales/orders` | Sales order totals and grouped sales activity | `REPORT_READ` + `SALES_READ` | Planned |
| `GET /api/v1/reports/procurement/purchases` | Purchase order and receiving totals | `REPORT_READ` + `PROCUREMENT_READ` | Planned |
| `GET /api/v1/reports/finance/summary` | Valuation, purchase cost, revenue, COGS, gross profit, and payables when their source data is reliable | `REPORT_READ` + `FINANCIAL_REPORT_READ` + the source domain read permission(s) | Planned; source data and permission are not implemented |
| `GET /api/v1/analytics/overview` | Dashboard KPIs composed from the same report services | Permission requirements of each requested metric; never return restricted metrics as zero or redact them silently | Planned |

The analytics overview can accept a `metrics` allowlist. If omitted, return only metrics the caller is authorized to see, with an explicit `availableMetrics` list. A request for a specifically named unauthorized metric should return the standard `FORBIDDEN` error. It must not use frontend fixture values.

Report endpoints are read-only. They do not accept an organization ID in the query or body. The active organization comes from authenticated tenant context.

## Standard response contracts

Use the existing `ApiSuccessResponse<T, M>` and `ApiErrorResponse` envelopes from `src/types/api.ts`.

Paginated detail report:

```json
{
  "ok": true,
  "data": {
    "items": [],
    "meta": {
      "page": 1,
      "pageSize": 20,
      "total": 0,
      "totalPages": 0,
      "hasNextPage": false,
      "hasPreviousPage": false
    }
  },
  "meta": {
    "report": "inventory.movements",
    "generatedAt": "2026-12-27T00:00:00.000Z",
    "range": {
      "start": "2026-12-01T00:00:00.000Z",
      "end": "2027-01-01T00:00:00.000Z"
    },
    "timeZone": "Asia/Dhaka"
  }
}
```

The timestamps above illustrate the shape only. `range` is omitted for current balance snapshots. Aggregate reports use the same outer envelope; `data` contains named totals and/or grouped `items`, and `meta` identifies the report, generation instant, effective date range, grouping interval, and display timezone. Do not overload pagination metadata with business totals.

Errors use the existing `{ "ok": false, "error": { "code", "message", "details" } }` shape. Invalid date ranges, unsupported filters, and unsupported sort fields are validation errors. Missing tenant membership and permissions use the existing authorization errors.

## Date and timezone semantics

- Persist and compare instants in UTC. Accept `start` and `end` as RFC 3339 timestamps with `Z` or an explicit UTC offset; normalize both to UTC before querying.
- Every range is **start-inclusive and end-exclusive**: `eventAt >= start AND eventAt < end`. Require `start < end`; reject malformed timestamps and ranges over a report-specific documented maximum.
- The time field is part of each report contract: stock movement uses `occurredAt`; sales order activity must name the lifecycle event being counted (`createdAt`, `confirmedAt`, or `fulfilledAt`); receiving uses `receivedAt`; purchase order activity uses its defined order event, not an ambiguous generic date.
- An optional IANA `timeZone` controls calendar bucket boundaries and labels only. Default it to `UTC`. It must not change stored instants or cause server-local timezone dependence.
- For date-picker input, clients should convert the user's local start-of-day and the start-of-day after the final selected date in the chosen IANA timezone into UTC instants. Send those instants as `start` and `end`; do not send an inclusive `23:59:59.999` boundary.
- Buckets (`day`, `week`, `month`) are formed in the requested timezone, then returned with ISO UTC bucket boundaries and a display label. Week start must be fixed to ISO Monday unless a later product decision changes it.
- A current inventory balance is a snapshot, not a historical as-of report. Do not accept a historical range or imply historical balances until a reliable valuation/balance snapshot or complete reconstructable ledger is available.

## Pagination and stable sorting

Follow the shared `parsePaginationParams` convention: `page` defaults to `1`, `pageSize` defaults to `20`, and `pageSize` is capped at `100`. Return `total`, `totalPages`, `hasNextPage`, and `hasPreviousPage` using the established pagination metadata shape.

Use an allowlist of report-specific `sortBy` values and `sortOrder=asc|desc`. Every ordering must be deterministic: append a unique stable tie-breaker such as the record ID or the complete group key. Grouped results should sort by the requested metric and then by a stable group key. Never interpolate client sort strings into raw SQL.

For large grouped reports, define whether pagination is over groups or source rows; this contract uses pagination over returned groups. If a report cannot produce a stable total cheaply, document an explicit cursor contract in that report before implementation rather than silently returning a misleading total.

## Decimal-safe values

- Keep quantities and monetary calculations in Prisma/PostgreSQL `Decimal`/`NUMERIC` operations. Never convert values to JavaScript `number` to sum, multiply, compare, or round report amounts.
- Serialize every Decimal result as a base-10 JSON string. Use fixed scale when the source contract defines one; preserve the domain scale for calculated values and document the scale on each field. Do not rely on implicit JSON serialization of Prisma Decimal objects.
- Counts may be JSON integers when within safe integer bounds. If a count can exceed `Number.MAX_SAFE_INTEGER`, return a decimal string.
- Do not hardcode `BDT` or another currency from the UI. The current transaction schema does not define a currency field, so monetary reports must either wait for a single-currency organization contract or a schema-supported currency dimension. Never aggregate unlike currencies.
- Avoid floating-point formatting in report services. Formatting for display belongs to clients and must operate on the returned decimal string with a decimal-safe formatter.

## Filters by report

Common query parameters are `start`, `end`, `timeZone`, `page`, `pageSize`, `sortBy`, and `sortOrder`, where relevant. Validate every filter and reject unknown enum values.

| Report | Specific filters | Date meaning and result |
| --- | --- | --- |
| Inventory balances | `warehouseId`, `productId`, `includeZero`, `sortBy=updatedAt|productId|warehouseId`, `sortOrder` | Current tenant-scoped snapshot. No historical range until supported by stored snapshots/ledger reconstruction. Return quantity, reserved quantity, and derived available quantity as decimal strings. |
| Inventory products | `warehouseId`, `productId`, `includeZero`, `sortBy=productId|sku|name|quantity|availableQuantity`, `sortOrder` | Group existing tenant balance rows by product and sum quantity and reserved quantity exactly. |
| Inventory warehouses | `productId`, `warehouseId`, `includeZero`, `sortBy=warehouseId|code|name|quantity|availableQuantity`, `sortOrder` | Group existing tenant balance rows by warehouse and sum quantity and reserved quantity exactly. |
| Inventory movements | `warehouseId`, `productId`, `type`, `direction`, optional `start` and `end`, `sortBy=occurredAt|productId|warehouseId|quantity`, `sortOrder` | `occurredAt` in `[start, end)` when the pair is supplied. Detail rows have deterministic ID tie-breaking. |
| Inventory movement summary | `warehouseId`, `productId`, `type`, `direction`, required `start` and `end` | Returns movement count, inbound quantity, outbound quantity, and net quantity. All quantities use Decimal arithmetic. |
| Sales orders | `customerId`, `warehouseId`, `productId`, `status`, `dateField=createdAt|confirmedAt|fulfilledAt`, `groupBy=day|week|month` | `start` and `end` filter the selected lifecycle field. Keep order count, line quantity, and order value distinct. Exclude cancelled orders from revenue totals by explicit rule; do not call order value recognized revenue without an agreed revenue policy. |
| Procurement purchases | `supplierId`, `warehouseId`, `productId`, `status`, `basis=ordered|received`, `groupBy=day|week|month` | Ordered basis uses the purchase order event and ordered quantity × unit cost. Received basis uses GRN receipt event and received quantity joined to the corresponding PO item cost. Label basis in the response. These are operational purchase amounts, not accounts payable. |
| Financial summary | `groupBy=day|week|month`, plus filters supported by each approved metric | Do not expose a metric until its source data and calculation policy are approved. Revenue, COGS, inventory valuation, profit, and payables must each state their event basis and policy version in response metadata. |
| Analytics overview | `start`, `end`, `timeZone`, `metrics` | Compose authorized metrics from shared report services. Metric definitions and date basis must match their source report exactly. |

## Tenant and permission rules

1. Resolve the caller's authenticated active `TenantContext`; never trust tenant identifiers supplied as report filters.
2. Enforce the permission requirement before running report queries. Tenant resolution and permission checks are not a substitute for query scoping.
3. Include `organizationId: context.organization.id` in every base query and every relation join/aggregate. Apply tenant scope before grouping, counting, or pagination. For raw SQL, bind the organization ID as a parameter and keep the join predicates tenant-aware.
4. Use only organization-scoped IDs for product, warehouse, customer, and supplier filters. A foreign-tenant or nonexistent filter target should not reveal its existence; return the established not-found/validation behavior used by the associated domain.
5. Do not include organization IDs in normal report rows unless the API explicitly requires them; the response is already tenant-bound.
6. Never cache across organizations. Any future cache key must include organization ID, normalized filters, permission-sensitive metric set, and report contract/version.

## Permission strategy

Keep `REPORT_READ` as the capability to use reporting APIs. Also require the matching domain read permission for operational detail and aggregates: `INVENTORY_READ`, `SALES_READ`, or `PROCUREMENT_READ`. The existing `REPORT_READ` definition is broad and does not distinguish operational reporting from sensitive financial data.

Add a separate `FINANCIAL_REPORT_READ` permission (proposed key: `financial_report:read`) before implementing financial reports. Require both `REPORT_READ` and `FINANCIAL_REPORT_READ` for inventory valuation, purchase cost totals, revenue, COGS, gross profit, and payables, plus the applicable source domain permission (`INVENTORY_READ`, `PROCUREMENT_READ`, or `SALES_READ`). Assign it by default to Owner, Admin, and Finance Officer roles; do not grant it implicitly to operational roles. Custom roles can be granted it explicitly. Update the canonical permission catalog, default-role tests, and permission checks in the implementation phase. This permission change is future work, not part of this documentation-only phase.

If a dashboard asks for several metrics with different permission requirements, authorize each metric independently. Never return zero for a metric that was omitted due to permission; zero is a business value and would be misleading.

## Shared server architecture

Keep responsibilities in the reporting server module:

- **Route handlers** parse the request, resolve tenant context, enforce permissions, and return the standard response/error envelopes.
- **Schemas** validate common and report-specific query parameters, including strict RFC 3339 parsing, IANA timezone names, filter enums, and sort allowlists.
- **Report services** define report semantics, compose filters, calculate exact values, and map Decimal values to documented string DTOs. Keep calculations reusable so analytics calls the same service as detailed reports.
- **Persistence adapters** issue organization-scoped Prisma queries and return typed rows/Decimal aggregates. Keep database-specific SQL in persistence, parameterized and tenant-scoped.
- **Shared helpers** normalize ranges, produce stable pagination/order, calculate timezone bucket boundaries, and serialize Decimal values. Do not add a parallel response or pagination convention.

Each report service should take an explicit organization ID and validated report input. A service should not resolve authentication itself. Prefer a single grouped query where possible; if a result requires multiple reads, use a transaction with an isolation level that gives the report a coherent snapshot, and document any remaining staleness.

## Data dependencies and implementation order

| Order | Work | Current data that can support it | Dependency or limitation |
| --- | --- | --- | --- |
| 1 | Shared contracts, auth, date parsing, pagination, Decimal DTOs | Existing tenant middleware, `REPORT_READ`, pagination helper, Decimal utility | Add tests for permissions, tenant filters, UTC normalization, end exclusivity, serialization, and deterministic sorting. |
| 2 | Inventory movement and current balance reports | `InventoryBalance`, `StockMovement`, products, warehouses | Current balance only; movement history does not contain unit cost. No historical valuation from quantity alone. |
| 3 | Procurement operational reports | `PurchaseOrder`, `PurchaseOrderItem.unitCost`, `GoodsReceivedNote`, GRN items | Can report ordered and received cost bases separately. Invoices, payments, taxes, landed costs, and payables are absent. |
| 4 | Sales activity reports | `SalesOrder`, `SalesOrderItem.quantity`, `unitPrice`, lifecycle timestamps | Can report order value under an explicitly chosen status/event basis. Currency, taxes, discounts, and a revenue-recognition policy are absent. |
| 5 | Financial source-of-truth design and schema work | Current operational costs and order prices are insufficient for accounting outputs | Define currency first. Add immutable inventory cost layers or cost ledger with transfer/adjustment/opening-stock rules; attach cost consumed at fulfillment for COGS; add supplier invoice, payment, allocation, due-date, and currency records for payables. Historical valuation may also require snapshots or a complete reconstructable ledger. These require a separately approved Prisma/migration phase. |
| 6 | Financial reports | Data from order 5 plus approved policies | Implement only metrics whose inputs are complete and auditable. Add reconciliation and integration tests against PostgreSQL. |
| 7 | Analytics overview | Shared operational and financial report services | Add only after source reports are stable; permission-filter metrics using the same contracts. |

No valuation method (FIFO, weighted average, or otherwise), COGS rule, supplier payable, revenue recognition rule, currency, or tax treatment is selected by this document. These decisions and their schema work must be approved before reporting claims are made.

## Checks for future implementation

Every report should have unit coverage for filter validation, date boundaries, tenant isolation, permission failures, stable sorting, pagination totals, Decimal aggregation, and empty results. Add PostgreSQL integration coverage for aggregate semantics, timezone bucketing across daylight-saving transitions, and any costing or payable calculations. Cross-check dashboard metric responses against the detailed report service. Documentation-only changes should be checked with `git diff --check` and a review of the final documentation diff; they do not require running migrations, seeds, or database tests.
