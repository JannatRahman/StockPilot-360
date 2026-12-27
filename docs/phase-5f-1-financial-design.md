# StockPilot 360 — Phase 5F-1: Financial Management Policy Documentation & Technical Design

**Document Status:** Draft for User Review (Phase 5F-1 Deliverable)  
**Target Stack:** Next.js App Router (Modular Monolith) · TypeScript · Prisma 7 · PostgreSQL · Better Auth  
**Repository Path:** `D:\StockPilot-360` *(Prompt referenced `C:\StockPilot-360`, which does not exist locally.)*  
**Prerequisite Audit:** [phase-5e-backend-audit.md](./phase-5e-backend-audit.md) — **Not yet completed** (no database, Prisma CLI, or upstream procurement/sales models installed yet).

> **Scope Notice:** Per Phase 5F-1 rules, this document defines approved policies, lifecycles, data architecture, constraints, permissions, and unresolved decisions. **No database changes, Prisma schema edits, migrations, backend service code, or frontend edits were performed in this phase.**

---

## 1. Approved Business Policy Baseline

### 1.1 Costing (FIFO)
- **Method:** First-In, First-Out (FIFO).
- **Cost Pool Key:** `(organizationId, warehouseId, productId)`.
- **Opening Inventory:** Requires explicit opening quantity and opening unit cost.
- **GRN Receipts:** Create new immutable FIFO cost layers per `(organizationId, warehouseId, productId, grnItemId)`.
- **Warehouse Transfers:** Move cost layers out of the source warehouse and into the destination warehouse while **preserving the original layer acquisition timestamp, origin reference, and unit cost** (carrying value is strictly conserved).
- **Sales Fulfillment:** Consumes oldest open FIFO layers in deterministic order (`receivedAt ASC, id ASC`) using row-level locking (`SELECT ... FOR UPDATE`) and records immutable COGS consumption rows.
- **Stock Adjustments:** Every positive/negative quantity or value adjustment creates an explicit, auditable `InventoryCostEvent`.
- **Immutability & Reversals:** Cost history rows are append-only; reversals emit compensating events rather than deleting or overwriting historical cost records.

### 1.2 Multi-Currency & FX
- **Currencies:** Full ISO 4217 3-letter uppercase currency support.
- **Base Currency:** Every organization has **exactly one** base currency (`BDT` is suggested default for new Bangladesh organizations — never hardcoded globally).
- **Base Currency Lock:** Once the first financial transaction exists for an organization (`baseCurrencyLockedAt IS NOT NULL`), base currency **cannot be changed** without a controlled accounting migration.
- **Exchange Rates:** Automatic FX provider integration with authorized manual override (manual overrides require permission + reason + audit entry). Historical FX rates are never overwritten.
- **FX Snapshotting:**
  - Invoice FX rate (`invoiceDate` rate) is **snapshotted at `APPROVED`**.
  - Payment FX rate (`paymentDate` rate) is **snapshotted at `POSTED`**.
- **FX Gain/Loss:**
  - **Realized FX Gain/Loss:** Calculated when a payment allocation settles an invoice in a foreign currency where `paymentFxRate ≠ invoiceFxRate`:
    `realizedFxBase = allocatedInvoiceBaseAtPaymentRate - allocatedInvoiceBaseAtInvoiceRate` (sign convention documented in §2.4).
  - **Unrealized FX Gain/Loss:** Calculated dynamically for as-of-date AP reporting on open foreign-currency balances using the closing rate on or before the report `asOfDate`.
- **Arithmetic & Segregation:** All calculations use PostgreSQL `NUMERIC`/`DECIMAL` (never JS floating-point `number`). Balances are **never** summed directly across different currencies; cross-currency totals are presented only after explicit base-currency conversion with rate metadata.

### 1.3 Supplier Invoice Matching
- **Many-to-Many Matching:** One invoice may match **multiple Purchase Orders** and **multiple Goods Received Notes (GRNs)** via explicit join/allocation tables.
- **Line-Level Receipt Allocations:** Invoice line quantities link to specific `GRNItem` records to guarantee cumulative invoiced quantity ≤ received quantity.
- **Non-PO Invoices:** Supported only with explicit `isNonPo = true` flag and elevated/additional approval requirement.
- **Tolerances:**
  - Quantity tolerance default: **0%** (`invoicedQty > receivedQty` requires authorized exception approval).
  - Price variance tolerance default: **2%**, configurable per organization.
  - Variances beyond configured limits block standard approval and require variance-exception approval.
- **Duplicate Prevention:** Normalized invoice number unique per `(organizationId, supplierId, normalizedInvoiceNumber)` (trimmed, uppercased, collapsed internal whitespace/punctuation rule defined in §6).
- **Corrections:** Approved/posted invoices are immutable; post-approval corrections require **Debit/Credit Adjustment** documents (`SupplierInvoiceAdjustment`).

### 1.4 Tax, Discount & Landed Cost
- **Tax Modes:** Support both `TAX_EXCLUSIVE` and `TAX_INCLUSIVE` pricing per invoice/line.
- **Discounts:** Support both line-level and invoice-level discounts (fixed amount or percentage), applied deterministically before or with tax according to explicit tax calculation order.
- **Landed Costs:** Support freight, customs duty, insurance, clearing/handling, and other charges.
- **Allocation Methods:** `QUANTITY`, `VALUE` (**default**), `WEIGHT`, and `VOLUME`.
- **Duplicate Allocation Prevention:** Enforce unique/idempotent allocation constraints per `(organizationId, landedCostDocumentId, targetCostLayerId)` and track `allocatedAmount` on source documents.
- **Cost Variances:** Any variance between receipt estimate and final billed landed cost or invoice price is recorded as an explicit `InventoryCostEvent` (`PRICE_VARIANCE` / `LANDED_COST_ADJUSTMENT`).

### 1.5 AP Recognition & Invoice Lifecycle
- **Lifecycle:** `DRAFT → SUBMITTED → APPROVED → POSTED` (plus `REJECTED` returning to `DRAFT` or terminal `CANCELLED` only from `DRAFT`/`SUBMITTED`).
- **AP Recognition Point:** Accounts Payable liability is recognized **at `APPROVED`**, **exactly once**.
- **Posting Rule:** Transition `APPROVED → POSTED` marks accounting posting complete (`postedAt`, `postingReference`) and **MUST NOT** recognize a duplicate AP liability.
- **Separation of Duties:** `submittedBy` / `createdBy` **cannot** be `approvedBy` (enforced both in service logic AND database `CHECK (approved_by_user_id IS NULL OR approved_by_user_id <> created_by_user_id)`).
- **Approval Thresholds:** Configurable org-level amount-based tiers (in base currency) supporting multi-tier or role-elevated approval for high-value invoices.
- **Immutability:** Once `APPROVED` or `POSTED`, header totals, line items, currency, FX snapshot, supplier, and receipt allocations are strictly immutable.

### 1.6 Supplier Payment Workflow
- **Lifecycle:** `DRAFT → POSTED → ALLOCATION` (posting and allocation are **separate** operations and separate API calls).
- **Multi-Invoice & Partial:** One posted payment can allocate across multiple invoices, and each invoice accepts multiple partial allocations.
- **Unallocated Supplier Credit:** `unallocatedAmount = paymentAmount - sum(activeAllocations)`. Remains as an open supplier credit for later allocation.
- **Cross-Currency Payments:** Payment currency may differ from invoice currency; allocation stores both `paymentCurrencyAmount`, `invoiceCurrencyAmount`, `settlementFxRate`, and base-currency equivalents + `realizedFxGainLossBase`.
- **Required Fields:** `paymentMethod` (`BANK_TRANSFER`, `CASH`, `CHEQUE`, `MOBILE_FINANCIAL_SERVICE`), `paymentReference`, and `paymentDate`.
- **FX Snapshot:** Payment FX rate is snapshotted at `POSTED`.

### 1.7 Payment Reversal
- **Full Reversal Only:** Partial payment reversals are strictly prohibited.
- **Atomic Reversal:** Inside one PostgreSQL transaction:
  1. Insert immutable `PaymentReversal` (unique `paymentId` so a payment can be reversed at most once).
  2. Mark all active `PaymentAllocation` rows linked to that payment as reversed (via compensating `AllocationReversal` rows or immutable `reversedAt`/`reversalId` markers — preserving original amounts intact).
  3. Recalculate affected invoice `settledAmount` / `outstandingAmount` and AP status (or derive authoritatively from active allocations + adjustments).
  4. Record immutable `AuditLog`.
- **Never Delete/Overwrite:** Original `SupplierPayment` amount, FX rate, reference, and allocations remain permanently readable for audit.
- **Requirements:** Explicit `reason`, authorized actor holding `SUPPLIER_PAYMENT_REVERSE`, and open accounting period for the reversal business date.

### 1.8 Accounting Periods & Timezone
- **Timezone:** Organization-specific IANA timezone (e.g., `Asia/Dhaka`).
- **Storage:** All timestamps stored in **UTC** (`TIMESTAMPTZ`).
- **Business Dates:** `DATE` fields (`invoiceDate`, `paymentDate`, `postingDate`, `reversalDate`) are interpreted in the organization's timezone.
- **Closed Periods:** Any financial mutation whose business date falls in a `CLOSED` or `LOCKED` period is rejected (`422 ACCOUNTING_PERIOD_CLOSED`).
- **Reopening:** Requires explicit permission + reason + audit record.
- **Historical Corrections:** Use adjustment entries posted into an **open** period rather than editing closed-period records.

### 1.9 Permissions & RBAC (No Global `SUPER_ADMIN`)
- **No Global `SUPER_ADMIN` Role:** Every authorization decision is strictly organization-scoped via `Membership` → `MembershipRole` → `Role` → `RolePermission`.
- **Granular Permission Keys:**

| Domain | Permission Key | Description |
| --- | --- | --- |
| Financial Reports | `FINANCE_REPORT_READ` | View financial reports, AP aging, valuation, COGS, FX |
| Accounts Payable | `AP_READ` | View supplier AP balances, open items, aging |
| Supplier Invoices | `SUPPLIER_INVOICE_READ` | Read supplier invoices, matching, adjustments |
| Supplier Invoices | `SUPPLIER_INVOICE_WRITE` | Create/edit/submit `DRAFT` supplier invoices |
| Supplier Invoices | `SUPPLIER_INVOICE_APPROVE` | Approve/reject submitted invoices (SoD enforced) |
| Supplier Invoices | `SUPPLIER_INVOICE_APPROVE_EXCEPTION` | Approve non-PO or over-tolerance invoices |
| Supplier Invoices | `SUPPLIER_INVOICE_POST` | Post `APPROVED` invoices (no double AP recognition) |
| Supplier Invoices | `SUPPLIER_INVOICE_ADJUST` | Create/approve debit or credit adjustments |
| Supplier Payments | `SUPPLIER_PAYMENT_READ` | Read supplier payments, allocations, credits |
| Supplier Payments | `SUPPLIER_PAYMENT_WRITE` | Create/edit `DRAFT` payments & allocate credits |
| Supplier Payments | `SUPPLIER_PAYMENT_POST` | Post `DRAFT` payments & snapshot FX rate |
| Supplier Payments | `SUPPLIER_PAYMENT_REVERSE` | Execute full payment reversal (with reason) |
| Inventory Costing | `INVENTORY_COST_READ` | View FIFO layers, cost events, landed costs, COGS |
| Inventory Costing | `INVENTORY_COST_WRITE` | Create opening costs, landed-cost allocations, cost adjustments |
| FX & Periods | `FX_RATE_OVERRIDE` | Manually override exchange rates with reason |
| FX & Periods | `ACCOUNTING_PERIOD_MANAGE` | Close / request reopen of accounting periods |
| FX & Periods | `FINANCE_CONFIG_MANAGE` | Configure tolerances, approval thresholds, timezone |

- **Default Role Mapping:**
  - `OWNER`: Full organization-level permissions (all keys above).
  - `ADMIN`: `FINANCE_REPORT_READ`, `AP_READ`, `SUPPLIER_INVOICE_READ`, `SUPPLIER_PAYMENT_READ`, `INVENTORY_COST_READ` by default; sensitive write/approve/post/reverse/override permissions must be explicitly assigned.
  - `FINANCE_OFFICER`: **Only** explicitly assigned financial permissions (zero implicit wildcard).
  - `PROCUREMENT_OFFICER`: Procurement-domain permissions (`PO`/`GRN` read/write, optional `SUPPLIER_INVOICE_READ`); no payment posting/reversal or approval of own invoices.
  - `INVENTORY_MANAGER`: Inventory/warehouse-domain permissions (`INVENTORY_COST_READ`, opening/adjustment within scope); no AP/payment permissions.
  - `VIEWER` / `AUDITOR`: Strictly read-only, permission-scoped (`*_READ` keys only). **All `POST`/`PUT`/`PATCH`/`DELETE` requests strictly return `403 Forbidden`.**

---

## 2. Core Financial Lifecycles

### 2.1 Supplier Invoice Lifecycle
```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> SUBMITTED: Submit (validate lines, duplicates, matching)
    DRAFT --> CANCELLED: Cancel draft
    SUBMITTED --> DRAFT: Reject / Request revision
    SUBMITTED --> APPROVED: Approve (SoD + tolerances + FX snapshot + recognize AP)
    APPROVED --> POSTED: Post (idempotent; NO duplicate AP liability)
    APPROVED --> APPROVED: Debit/Credit Adjustment (separate immutable doc)
    POSTED --> POSTED: Debit/Credit Adjustment (separate immutable doc)
```

- **AP Recognition Invariant:** AP liability row / `approvedAt` marker is created **atomically during `SUBMITTED → APPROVED`**. A unique constraint on `ap_ledger_entries(organization_id, source_type, source_id)` where `source_type = 'INVOICE_APPROVAL'` guarantees AP liability can **never** be recognized twice, including during retries or `POSTED` transitions.

### 2.2 Supplier Payment Lifecycle
```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> CANCELLED: Cancel draft
    DRAFT --> POSTED: Post (snapshot payment FX rate, ref & date required)
    POSTED --> POSTED: Allocate (1..N invoices, partial OK, remainder = unallocated credit)
    POSTED --> REVERSED: Full Reversal Only (SUPPLIER_PAYMENT_REVERSE + reason + reverse all allocations)
```

### 2.3 Accounts Payable (AP) Balance Derivation
Authoritative balances per `(organizationId, supplierId, currencyCode)` as of `asOfDate`:
- **Original Liability:** Sum of `APPROVED`/`POSTED` invoices with `invoiceDate ≤ asOfDate` (AP recognized).
- **Adjustments:** `+ DEBIT_NOTE` / `- CREDIT_NOTE` approved on or before `asOfDate`. *(Note: confirm sign convention for supplier credit vs debit memo in §7!)*
- **Settled Amount:** Sum of active (non-reversed as of `asOfDate`) `PaymentAllocation.invoiceCurrencyAmount`.
- **Invoice Outstanding:** `invoiceTotal + debitAdjustments - creditAdjustments - activeAllocations`.
- **Unallocated Supplier Credit:** Sum of posted (non-reversed as of `asOfDate`) payments minus their active allocations, grouped by `paymentCurrency`.
- **Aging Buckets:** `Current` (not yet due), `1–30`, `31–60`, `61–90`, `90+` days past `dueDate` relative to `asOfDate`.

### 2.4 Multi-Currency & FX Sign Convention
- Rate representation: **`1 transactionCurrency = fxRate baseCurrency`** (e.g., `1 USD = 120.50000000 BDT`), stored as `Decimal(20, 8)`.
- `baseAmount = roundHalfUp(transactionAmount * fxRate, baseCurrencyDecimals)` (typically 2 decimals for BDT/USD, 0 for JPY, 3 for KWD).
- **AP Realized FX Gain/Loss (at payment allocation):**
  - `carryingBaseAtInvoiceRate = roundHalfUp(allocatedInvoiceAmount * invoiceFxRate, scale)`
  - `settlementBaseAtPaymentRate = roundHalfUp(allocatedInvoiceAmount * effectiveSettlementFxRate, scale)`
  - `fxDiff = carryingBaseAtInvoiceRate - settlementBaseAtPaymentRate`
    - Positive (`> 0`) = **FX Gain** (settled using less base currency than booked AP liability).
    - Negative (`< 0`) = **FX Loss** (settled using more base currency than booked AP liability).

### 2.5 FIFO Costing, Landed Cost & COGS Lifecycle
```mermaid
flowchart LR
    OPEN["Opening Inventory\n(qty + unitCost)"] --> LAYER["InventoryCostLayer\n(org, warehouse, product)"]
    GRN["GRN Receipt"] --> LAYER
    LC["Landed Cost Allocation\n(VALUE default)"] --> EVENT["InventoryCostEvent\n(append-only)"]
    EVENT --> LAYER
    LAYER -->|"SELECT FOR UPDATE\n(receivedAt ASC, id ASC)"| CONSUME["FifoConsumption\n(immutable)"]
    CONSUME --> COGS["Sales Fulfillment COGS"]
    LAYER -->|"Transfer Out + In\n(preserve unitCost & originDate)"| DST["Destination Warehouse\nInventoryCostLayer"]
```

---

## 3. Data Ownership, Tenant Boundaries & Transaction Architecture

### 3.1 Strict Tenant Isolation Rules
- Every financial table includes non-nullable `organizationId`.
- Parent tables expose `@@unique([organizationId, id])`.
- Child/join tables reference parents via **composite foreign keys** `(organizationId, parentId) REFERENCES parent(organizationId, id)`.
- Every repository method requires a verified `TenantSession` (`organizationId`, `userId`, `membershipId`, `permissions`) derived from Better Auth + PostgreSQL — **never** from client headers or request body.

### 3.2 Decimal Precision Standards
| Data Category | PostgreSQL Type | Rationale |
| --- | --- | --- |
| Quantities | `NUMERIC(18, 4)` | Matches existing `InventoryBalance` & `StockMovement` |
| Monetary amounts (invoice, payment, AP, COGS) | `NUMERIC(20, 4)` | Prevents overflow and preserves sub-cent intermediates |
| Unit costs (FIFO layers, adjustments) | `NUMERIC(20, 6)` | Eliminates rounding drift across large quantity pools |
| Exchange rates (`fxRate`) | `NUMERIC(20, 8)` | Covers low-value and high-precision ISO 4217 pairs |
| Percentages (tax, discount, tolerance) | `NUMERIC(7, 4)` | Supports up to `999.9999%` with 4-decimal precision |

### 3.3 Transaction Boundaries & Concurrency Strategy
1. **Invoice Approval:** Single `Serializable` / row-locked transaction: check accounting period open → check SoD → check tolerances/exception flag → fetch/snapshot FX rate → insert AP recognition entry (unique guard) → update invoice status to `APPROVED` → write `AuditLog`.
2. **Invoice Posting:** Single transaction: lock invoice row → assert `APPROVED` → assert no duplicate posting → set `POSTED`, `postedAt`, `postingReference` → record `PRICE_VARIANCE` cost events if applicable → write `AuditLog`. *(No AP entry inserted here.)*
3. **Payment Posting:** Single transaction: lock payment → check period open → require reference & date → snapshot FX rate → set `POSTED` → write `AuditLog`.
4. **Payment Allocation:** Single transaction: lock `SupplierPayment` AND target `SupplierInvoice`(s) in **deterministic ID order** (deadlock prevention!) → verify `sum(newAllocations) <= payment.unallocatedAmount` → verify `newAlloc <= invoice.outstandingAmount` → compute realized FX → insert `PaymentAllocation` → update invoice settled/status → write `AuditLog`.
5. **Payment Reversal:** Single transaction: lock payment + all its active allocations + affected invoices in deterministic order → verify not already reversed (`PaymentReversal.paymentId` UNIQUE) → verify open period → insert `PaymentReversal` → mark allocations reversed → recompute invoice balances → write `AuditLog`.
6. **FIFO Consumption / Transfer / Fulfillment:** Single transaction locking `(organizationId, warehouseId, productId)` pool: **never** commit `StockMovement` separately from `InventoryCostLayer`, `FifoConsumption`, and `InventoryCostEvent`.

---

## 4. Proposed Schema Architecture (Extensions vs New Models)

> **Important Prerequisite Note:** Upstream `Supplier`, `PurchaseOrder`, `GoodsReceivedNote`, `SalesOrder`, `Fulfillment`, `StockTransfer`, `StockAdjustment`, and `AuditLog` models do not yet exist in `prisma/schema.prisma`. Phase 5F-2 must either coordinate with those baseline models first or define the minimal normalized subset cleanly as additive migrations.

### 4.1 Extensions to Existing Models
- **`Organization`**: Add `baseCurrencyCode` (String, FK to `Currency`), `baseCurrencyLockedAt` (DateTime?), `timezone` (String, default `"UTC"`), `invoiceQtyTolerancePct` (`Decimal(7,4)`, default `0`), `invoicePriceTolerancePct` (`Decimal(7,4)`, default `2`), `defaultLandedCostMethod` (enum, default `VALUE`).
- **`Product`**: Add optional `weightKg` (`Decimal(14,4)?`), `volumeM3` (`Decimal(14,4)?`) for weight/volume landed-cost allocation.
- **`StockMovement`**: Add optional `idempotencyKey` (String?, unique per org), `createdByUserId` (String?), `businessDate` (Date?).

### 4.2 New Financial Models (Proposed)
1. **Reference & Period Control:**
   - `Currency` (ISO 4217 catalog: `code`, `name`, `minorUnits`, `symbol`, `isActive`)
   - `ExchangeRate` (`organizationId?`, `fromCurrency`, `toCurrency`, `rateDate`, `rate` `Decimal(20,8)`, `source` `PROVIDER|MANUAL_OVERRIDE`, `overrideReason?`, `createdByUserId?`)
   - `AccountingPeriod` (`organizationId`, `code`, `startDate`, `endDate`, `status` `OPEN|CLOSED|LOCKED`, `closedAt?`, `closedByUserId?`, `reopenedReason?`)
   - `InvoiceApprovalThreshold` (`organizationId`, `minBaseAmount`, `maxBaseAmount?`, `requiredPermissionKey`, `isActive`)
2. **Supplier Invoicing & Matching:**
   - `SupplierInvoice` (org, supplier, `invoiceNumber`, `normalizedInvoiceNumber`, `isNonPo`, `currencyCode`, `fxRate`, `fxRateSnapshotAt?`, `taxMode`, `subtotal`, `discountTotal`, `taxTotal`, `totalAmount`, `baseTotalAmount`, `invoiceDate`, `dueDate`, `postingDate?`, `status`, `createdByUserId`, `submittedByUserId?`, `approvedByUserId?`, `approvedAt?`, `postedAt?`, `idempotencyKey?`)
   - `SupplierInvoiceItem` (org, invoice, product?, description, `quantity`, `unitPrice`, `discountType`, `discountValue`, `taxRate`, `taxAmount`, `lineTotal`, `poItemId?`, `matchedUnitPrice?`, `priceVariancePct?`)
   - `SupplierInvoicePurchaseOrder` (join: org, invoice, purchaseOrder)
   - `SupplierInvoiceReceiptAllocation` (line-level: org, invoiceItem, grnItem, `allocatedQty`, `allocatedAmount`)
   - `SupplierInvoiceAdjustment` (debit/credit notes: org, invoice, `adjustmentNumber`, `type` `DEBIT|CREDIT`, `currencyCode`, `fxRate`, `amount`, `baseAmount`, `reason`, `status`, `adjustmentDate`, `createdByUserId`, `approvedByUserId?`, `postedAt?`)
3. **Accounts Payable Ledger (Append-Only Recognition):**
   - `ApLedgerEntry` (org, supplier, `currencyCode`, `entryType` `INVOICE_APPROVAL|ADJUSTMENT_DEBIT|ADJUSTMENT_CREDIT|PAYMENT_ALLOCATION|ALLOCATION_REVERSAL`, `sourceType`, `sourceId`, `amount`, `baseAmount`, `fxRate`, `businessDate`, `periodId`) — `@@unique([organizationId, sourceType, sourceId, entryType])` guarantees **exact-once AP recognition**.
4. **Supplier Payments, Allocations & Reversals:**
   - `SupplierPayment` (org, supplier, `paymentNumber`, `currencyCode`, `fxRate?`, `fxRateSnapshotAt?`, `amount`, `baseAmount?`, `paymentMethod`, `paymentReference`, `paymentDate`, `status` `DRAFT|POSTED|REVERSED|CANCELLED`, `idempotencyKey?`, `createdByUserId`, `postedByUserId?`, `postedAt?`)
   - `PaymentAllocation` (org, payment, invoice, `paymentCurrencyAmount`, `invoiceCurrencyAmount`, `settlementFxRate`, `invoiceBaseAmountAtInvoiceRate`, `invoiceBaseAmountAtPaymentRate`, `realizedFxGainLossBase`, `allocatedAt`, `allocatedByUserId`, `reversedAt?`, `reversalId?`, `idempotencyKey?`)
   - `PaymentReversal` (org, `paymentId` UNIQUE, `reversalNumber`, `reversalDate`, `reason`, `reversedByUserId`, `reversedAt`, `periodId`)
5. **FIFO Costing, Landed Costs & COGS:**
   - `InventoryCostLayer` (org, warehouse, product, `sourceType` `OPENING|GRN|TRANSFER_IN|ADJUSTMENT`, `sourceId`, `originLayerId?`, `receivedAt`, `originalQty`, `remainingQty`, `originalUnitCost`, `effectiveUnitCost`, `currencyCode`, `isClosed`)
   - `InventoryCostEvent` (append-only: org, warehouse, product, `layerId?`, `eventType` `OPENING_COST|RECEIPT_COST|CONSUMPTION|TRANSFER_OUT|TRANSFER_IN|LANDED_COST_ALLOCATION|PRICE_VARIANCE|STOCK_ADJUSTMENT|REVERSAL`, `quantityDelta`, `unitCost`, `valueDelta`, `stockMovementId?`, `referenceType`, `referenceId`, `idempotencyKey`, `businessDate`, `periodId`, `createdByUserId`)
   - `FifoConsumption` (append-only: org, `layerId`, `warehouseId`, `productId`, `sourceType` `SALES_FULFILLMENT|TRANSFER_OUT|ADJUSTMENT_OUT`, `sourceId`, `quantityConsumed`, `unitCost`, `totalCost`, `consumedAt`)
   - `LandedCostDocument` & `LandedCostAllocation` (org, `costType` `FREIGHT|CUSTOMS_DUTY|INSURANCE|HANDLING|OTHER`, `allocationMethod` `QUANTITY|VALUE|WEIGHT|VOLUME`, `currencyCode`, `fxRate`, `totalAmount`, `baseTotalAmount`, `allocatedQty`/`allocatedAmount` per target GRN item / cost layer)

---

## 5. Key Indexes & Database CHECK Constraints

### Critical Unique & Idempotency Constraints
- `SupplierInvoice`: `UNIQUE (organization_id, supplier_id, normalized_invoice_number)`
- `SupplierInvoice`: `UNIQUE (organization_id, idempotency_key)` (partial where non-null)
- `SupplierPayment`: `UNIQUE (organization_id, idempotency_key)` (partial where non-null)
- `PaymentReversal`: `UNIQUE (organization_id, payment_id)` (enforces single full reversal)
- `ApLedgerEntry`: `UNIQUE (organization_id, source_type, source_id, entry_type)` (prevents duplicate AP recognition)
- `LandedCostAllocation`: `UNIQUE (organization_id, landed_cost_document_id, target_layer_id)` (prevents duplicate cost allocation)
- `InventoryCostEvent`: `UNIQUE (organization_id, idempotency_key)` (partial where non-null)
- `AccountingPeriod`: PostgreSQL `EXCLUDE USING gist (organization_id WITH =, daterange(start_date, end_date, '[]') WITH &&)` (prevents overlapping periods per org)

### Critical CHECK Constraints (Added in Raw SQL Migration)
- `quantity > 0` on invoice items, receipt allocations, FIFO consumptions, and positive layer receipts
- `remaining_qty >= 0 AND remaining_qty <= original_qty` on `InventoryCostLayer`
- `amount > 0` on `SupplierPayment` and `PaymentAllocation`
- `fx_rate > 0` on invoices, payments, exchange rates, adjustments
- `approved_by_user_id IS NULL OR approved_by_user_id <> created_by_user_id` on `SupplierInvoice` (enforces SoD at DB level!)
- `status` & `fx_rate` consistency (e.g., `APPROVED`/`POSTED` invoices must have `approved_at IS NOT NULL` and `fx_rate IS NOT NULL`)

### Key Reporting & Locking Indexes
- `InventoryCostLayer (organization_id, warehouse_id, product_id, is_closed, received_at, id)` — covers FIFO consumption locking query
- `SupplierInvoice (organization_id, supplier_id, currency_code, status, due_date)` — covers AP aging & supplier balance reports
- `ApLedgerEntry (organization_id, supplier_id, currency_code, business_date)` — covers as-of-date AP reports
- `PaymentAllocation (organization_id, invoice_id, reversed_at)` and `(organization_id, payment_id)` — covers settlement & reversal queries
- `InventoryCostEvent (organization_id, warehouse_id, product_id, business_date, id)` — covers cost history & valuation audits
- `AuditLog (organization_id, resource_type, resource_id, created_at)` — covers compliance lookups

---

## 6. Normalization & Rounding Rules
- **Normalized Invoice Number:** `raw.trim().toUpperCase().replace(/\s+/g, " ")` — consider whether stripping dashes/slashes (`INV-01` vs `INV01`) should also collide (flagged in §7).
- **Rounding Mode:** `ROUND_HALF_UP` to the currency's ISO 4217 `minorUnits` on final monetary line/document totals; keep 6 decimals on unit costs and 8 decimals on FX rates.
- **Tax-Inclusive Back-Calculation:** `net = round(gross / (1 + taxRate/100))`, `tax = gross - net` (so `net + tax === gross` with zero penny discrepancy).
- **Landed Cost Residual Penny:** When allocating a landed cost across N layers, assign any rounding remainder (`total - sum(allocated)`) deterministically to the largest-value layer so allocated sum equals document total exactly.

---

## 7. Unresolved Implementation Details (Decisions Needed Before Phase 5F-2)

Please confirm your preference on these items before schema generation:

1. **Workspace Path:** Confirm work should continue in `D:\StockPilot-360` on branch `feat/sales-finance-auditor`.
2. **Database & Dependencies Setup:** Confirm approval to install Prisma 7 (`prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg`, `@types/pg`), `zod`, and `vitest` — and ensure a PostgreSQL dev/test instance + backup tooling (`pg_dump`/`psql`) are available.
3. **Upstream Models Timing:** `Supplier`, `PurchaseOrder`, `GoodsReceivedNote`, `SalesOrder`, `Fulfillment`, `StockTransfer`, `StockAdjustment`, and `AuditLog` do not exist in `prisma/schema.prisma` yet. Should Phase 5F-2 add those prerequisite models alongside Phase 5F models in an additive migration, or do you want a separate upstream schema step first?
4. **Invoice Number Normalization:** Should `"INV-001"` and `"INV 001"` / `"INV001"` be treated as duplicates (strip punctuation/spaces) or only trim + uppercase + collapse whitespace?
5. **Supplier Debit/Credit Adjustment Sign Convention:** Confirm standard AP meaning:
   - `CREDIT_NOTE` (from supplier) **reduces** AP liability.
   - `DEBIT_NOTE` (additional supplier charge / invoice undercharge) **increases** AP liability.
6. **Non-PO & Over-Tolerance Approval:** Can a single user with `SUPPLIER_INVOICE_APPROVE_EXCEPTION` approve directly (still enforcing creator ≠ approver), or must it require two distinct approvers?
7. **Discount vs Tax Ordering:** Should invoice-level discounts be prorated across tax lines proportionally before computing tax (standard VAT/GST behavior in Bangladesh)?
8. **FX Rate Provider:** Which automatic FX provider should be integrated (e.g., pluggable interface defaulting to manual/cached DB rates with an adapter for Open Exchange Rates / ExchangeRate-API / Bangladesh Bank), and how should missing same-day rates behave (use most recent prior rate within X days vs block)?
9. **Unrealized FX Reporting Scope:** Confirm unrealized FX gain/loss is report-time only (no automatic period-end journal revaluation entries in Phase 5F).
10. **Existing `SUPER_ADMIN` Cleanup:** Confirm whether `SUPER_ADMIN` in `src/types/role.ts` and `src/lib/billing/authorization.ts` should be deprecated/removed in a backend auth cleanup step (leaving existing Owner preview UX untouched).
