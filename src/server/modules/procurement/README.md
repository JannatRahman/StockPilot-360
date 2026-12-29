# Procurement backend

Purchase orders and goods received notes are exposed under `/api/v1`:

- `GET` and `POST /purchase-orders`
- `GET` and `PATCH /purchase-orders/{purchaseOrderId}`
- `POST /purchase-orders/{purchaseOrderId}/submit`
- `POST /purchase-orders/{purchaseOrderId}/cancel`
- `GET` and `POST /goods-received-notes`
- `GET /goods-received-notes/{grnId}`

Operations require an active organization context and the corresponding
procurement permission. Reads are organization-scoped. Purchase orders can be
edited only while `DRAFT`, submitted to `ORDERED`, and cancelled while `DRAFT`
or `ORDERED`. Receiving is allowed for `ORDERED` and `PARTIALLY_RECEIVED`
orders; each receipt updates the PO item totals and moves the order to
`PARTIALLY_RECEIVED` or `RECEIVED`.

GRN creation runs in a database transaction that locks the purchase order and
inventory balances, prevents over-receiving, updates `InventoryBalance`, writes
`INBOUND` `StockMovement` rows with their resulting `balanceAfter`, persists the
GRN, and records the audit event. If a PO specifies a warehouse, receipts must
use that warehouse. Purchase order and GRN creation accept an `Idempotency-Key`
header (or body key) and replay matching requests without repeating writes.
