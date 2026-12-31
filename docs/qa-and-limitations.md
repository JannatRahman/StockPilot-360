# QA evidence and known limitations

## Verification record

This record was updated after the final database-independent verification pass on 2026-12-31. No live dashboard session or shared-database operation was performed.

| Check | Result | Evidence / scope |
| --- | --- | --- |
| Vitest | **Passed: 323/323 in 47 files** | `npm run test:vitest`. The first restricted attempt hit Windows `spawn EPERM`; the explicit run completed in the approved process environment. |
| Node test runner | **Passed: 80/80** | `npm run test:node`; 13 explicitly listed Node test files. Node emitted module-type performance warnings, not test failures. |
| TypeScript | **Passed** | `tsc --noEmit`; no diagnostics. |
| ESLint | **Passed with warnings** | `npm run lint`: 0 errors, 38 warnings. Warnings are unused variables/imports across existing marketing, service, and test files. |
| Production build | **Passed in isolation with Webpack** | Next.js 16.5.3 `next build --webpack` completed with exit code 0 and generated all 175 static pages in a temporary project copy. The repository `.next` and `.env` were excluded from the copy; `.next` was preserved. |
| Configured Turbopack build | **Not verified** | The safe copy used an external `node_modules` junction, which Turbopack rejected as outside its root. This was an isolation limitation, not an application compilation error. |
| Documentation consistency review | **Performed** | Compared the documentation with `package.json`, `prisma.config.ts`, `vitest.config.ts`, Prisma schema/migration layout, route inventory, and dashboard disclosures. |
| `git diff --check` | **Passed** | Exit code 0. Git emitted line-ending conversion notices for files in the broader worktree; it reported no whitespace errors. |

Coverage was not collected. The test suites are database-independent; no shared database was accessed for this verification.

The isolated build emitted a Next.js warning that `experimental.turbopackPluginRuntimeStrategy = "forceWorkerThreads"` bypasses protection for a known Node.js 24.13+ worker teardown issue. The Webpack build completed; the configured Turbopack build remains unverified.

## Functional limitations to disclose

### GRN and FIFO currency contract

**GRN-to-FIFO costing is blocked by the missing purchase-order currency contract.** The application has GRN persistence and costing APIs/services, but a receipt cannot safely determine its currency interpretation or conversion basis from an agreed purchase-order/item contract. Do not report GRN FIFO layer posting as complete until that contract is defined and the path is implemented and verified.

### Dashboard sections using demonstration data

The dashboard is a mixture of live organization-scoped API data, browser-only fixtures, and explicitly unavailable views. Demonstration areas identified in the current UI include:

- **Sales Manager:** dashboard analytics, legacy order/detail tables, reservations/fulfillment legacy tables, customer directory/order-spend portions, and sales report charts/aggregates/export.
- **Procurement Officer:** dashboard KPIs/charts, portions of supplier editing, payment ledger, and GRN discrepancy/expected-delivery coordination. Live supplier, PO, and GRN records are presented separately where available.
- **Finance Officer:** dashboard charts/transaction details; legacy valuation/COGS filters, charts, and tables; profitability and purchase spend views; and parts of finance reports/export. Some live finance report panels coexist with these views.
- **Organization Owner:** sales and procurement report charts use demo datasets.
- **Viewer/Auditor:** legacy sales and procurement tables are demo data; live order and purchase-order sections are separately identified.
- **Inventory Manager:** product CSV import is local demo behavior. Some inventory tabs (for example batch/expiry and unsupported valuation or velocity reports) are explicitly unavailable rather than live.
- **Warehouse Manager:** discrepancy notes and some dashboard/report aggregates use demo data; storage-location details and transfer features may be unavailable when the related API is unavailable. Dispatch uses live picked orders and fulfillment records; the UI does not claim packing as persisted, and dispatch controls are permission-gated.
- **Super Admin:** platform-wide records/controls are demo or session state where the platform APIs are absent; plan controls are a static demo catalog. Profile password feedback is preview-only.

These descriptions are intentionally scoped: a page may have both live and demo sections. Use the on-screen notice and the relevant API/service as the authority for an individual action.

### Other known gaps

- Supplier invoice and payment surfaces contain unavailable/limited backend workflows; do not imply every payment control persists.
- Email delivery for workspace invitations is unavailable; invitation records can be managed through the available API.
- The shared local PostgreSQL connection is still unresolved: `.env` targets loopback port 5432 (no response); the local PostgreSQL service accepts connections on port 8000 but rejects the current connection credentials with PostgreSQL `28P01`. Prisma migration status is unknown. No `.env` edit or migration was made.
- Google credential strings are present in `.env`, but their validity and the Google OAuth Console authorized callback configuration were not verified. Live registration, login, OAuth, and organization-resolution flows therefore remain unverified.
- This repository has no generated OpenAPI document, confirmed deployment URL, final screenshot evidence set, or verified team-contribution record.
- The assignment document `DOCUMENT.MD` contains requirements beyond demonstrated application behavior. Each requirement still needs evidence before being labeled implemented and verified.

## Original assignment deliverables without repository evidence

The checklist in `DOCUMENT.MD` is still unchecked and several supporting artifacts are not present or not complete. Treat these as outstanding submission items:

- Requirement artifacts: BRD, PRD, SRS, and FRS with implementation status mapped to current behavior.
- Visual/data design evidence: generated ERD, a role/permission matrix, and final application screenshots/UI evidence.
- QA artifacts: black-box and white-box test cases, coverage evidence, and a bug/defect tracking board. Automated execution evidence is now recorded above; coverage is not established.
- Delivery/evaluation artifacts: deployment details or delivery walkthrough, AI usage and verification record, independently supported team contribution evidence, and the final presentation.
- API detail: this repository has a route-family overview, but no generated OpenAPI specification or exhaustive endpoint-by-endpoint request/response reference.

The setup guide, architecture overview, README, and known-limitations record are present in this repository. Their presence does not close the outstanding artifacts above.

## Suggested evidence for final evaluation

After the shared development database is available, record its reviewed migration status and capture black-box evidence for login/tenant access, product and stock operations, procurement and receipt, sales reservation/fulfillment, role restrictions, and the reports claimed as live. Keep results marked blocked or not run when no execution evidence exists.
