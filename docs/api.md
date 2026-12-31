# API overview

## Conventions

HTTP APIs are implemented as Next.js Route Handlers under `/api/v1` (with auth, Stripe webhook, and checkout routes also outside that prefix). Inspect the corresponding handler and Zod schema for exact request and response shapes: there is no generated OpenAPI specification in this repository. Authenticated operations require a valid session and applicable role/permission; organization-scoped operations resolve and authorize tenant context server-side. Errors and validation responses are returned by individual handlers, so clients should handle non-2xx responses and should not assume one undocumented global error envelope.

This is an endpoint inventory, not a claim that every route is a complete persistence workflow. Some routes expose deliberate unavailable states or have limited behavior. Dashboard fixture records are not API records.

## Route groups

| Area | Route families | Representative operations |
| --- | --- | --- |
| Health and identity | `/api/v1/health`, `/api/auth/*` | Health check; Better Auth endpoints |
| Organization and access | `/api/v1/organizations`, `/memberships`, `/memberships/[membershipId]`, `/invitations`, `/roles`, `/permissions`, `/users` | Organization, membership, invitation, role, and permission reads/updates as defined by handlers |
| Catalog and locations | `/api/v1/products`, `/categories`, `/warehouses`, `/warehouse-bins`, `/customers`, `/suppliers` | Organization-scoped catalog and directory operations |
| Inventory | `/api/v1/inventory`, `/stock-movements`, `/stock-adjustments`, `/stock-counts`, `/transfers`, `/reports/inventory/*` | Balances, movement history, adjustments/reversals, counts, transfers, and inventory reports including low stock |
| Procurement | `/api/v1/purchase-requisitions`, `/purchase-orders`, `/goods-received-notes`, `/purchase-returns`, `/approvals` | Requisition, PO, receipt, return, and approval lifecycle operations |
| Sales | `/api/v1/sales-orders`, `/reservations`, `/fulfillments`, `/returns` | Order lifecycle, reservation actions, fulfillment, and returns |
| Costing and finance | `/api/v1/inventory-costing/*`, `/supplier-invoices`, `/supplier-payments`, `/accounts-payable`, `/finance`, `/finance/reports/*` | Cost layers/events, landed costs, costing actions, invoice/payment/AP operations, and finance reports |
| Platform and billing | `/api/v1/plans`, `/subscriptions`, `/analytics`, `/audit-logs`, `/notifications`, `/uploads`; `/api/checkout-sessions`, `/api/webhooks/stripe` | Plan/subscription, platform or operational reads, uploads, checkout, and Stripe webhook handling |

## Workflow notes

- Purchase order and GRN APIs do not imply GRN-to-FIFO posting is available. The costing post path is blocked by the unresolved PO currency contract; see [known limitations](qa-and-limitations.md).
- Finance reports include FIFO cost history, inventory valuation, COGS, AP aging, landed cost, currency, FX, supplier invoice/payment, and summary route families. Availability depends on required data and endpoint implementation.
- Purchase orders, goods receipt, sales fulfillment, transfers, and financial operations should be read together with their domain handlers/services under `src/server/modules` and `src/server/modules/finance`.

## Finding exact contracts

The source of truth for each endpoint is its route file under `src/app/api`, followed by the imported handler, schema, and service. Dynamic segments are shown in brackets (for example, `/api/v1/sales-orders/[salesOrderId]/fulfill`). This overview intentionally does not invent payload examples or method guarantees where contracts vary by route.
