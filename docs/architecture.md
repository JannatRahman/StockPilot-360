# Architecture

## Current shape

StockPilot 360 is a single Next.js application and deployment unit. The App Router in `src/app` contains route pages and Route Handlers. UI code is in `src/components`; shared browser-side API clients are in `src/lib` and `src/hooks`; server-side domain modules are in `src/server/modules`. Prisma schema, configuration, seeds, and active migrations are under `prisma/` and `prisma.config.ts`.

The stack is Next.js 16, React 19, TypeScript, Tailwind CSS 4, Prisma 7 with PostgreSQL, Better Auth, Zod, Vitest, and Stripe. The configured Next.js options are in `next.config.ts`. Route Handlers under `/api/v1` delegate into handlers/services and persistence modules for their domains. The exact degree of persistence varies by workflow; a route existing does not mean every adjacent dashboard element is live.

## Request and tenant flow

1. A browser page calls an organization-aware client or hook.
2. A Route Handler parses input and resolves session/organization context using server-side auth helpers.
3. Domain handlers/services apply validation and business rules, then use Prisma or the applicable service store.
4. The route returns JSON; UI state displays loading, error, empty, and success states.

Organization-owned data is modeled with `organizationId`. Authorization and tenant scoping are implemented in server paths and should be reviewed together with each endpoint; client-provided organization identifiers are context selectors, not proof of access. Some legacy/demo dashboard state is browser-only and not persisted. See [API documentation](api.md) and [QA/limitations](qa-and-limitations.md).

## Main domain boundaries

- **Identity and tenancy:** users, sessions, organizations, memberships, roles, permissions, and invitations.
- **Catalog and inventory:** products, categories, warehouses, balances, stock movements, adjustments, stock counts, and low-stock reports.
- **Procurement:** suppliers, requisitions, purchase orders, goods received notes, and purchasing reports.
- **Sales and fulfillment:** customers, sales orders, reservations, fulfillment, returns, and stock movements.
- **Finance:** FIFO cost layers and events, landed costs, supplier invoices and payments, AP, COGS, currency/FX and finance reports.
- **Platform and billing:** plans, subscriptions, Stripe checkout/webhook routes, and platform-facing dashboard areas.

## Persistence and transactions

Prisma is configured for PostgreSQL through `prisma.config.ts`; the schema is `prisma/schema.prisma`. Inventory-changing workflows coordinate balance and movement records, and finance services record costing activity. Verify each workflow’s actual persistence and transactional behavior in its implementation; dashboard fixture state is not database state. Migration files in `prisma/migrations` are the active migration directory; archived migration SQL is retained separately under `prisma/migrations-archive`.

## FIFO and GRN boundary

FIFO costing is represented by server-side finance services and inventory-costing endpoints. **Posting a GRN into FIFO cost layers is currently blocked because the purchase-order currency contract is missing.** A reliable receipt cost cannot be selected or converted without an agreed currency source/meaning on purchase orders and their items. Do not infer that GRN persistence implies FIFO costing has been posted. The exact status is tracked in [known limitations](qa-and-limitations.md).

## Deliberate scope and limitations

Unit, integration, Node, TypeScript, and lint checks have been run; a production build completed in an isolated copy with Webpack. The application is not deployment-ready until the intended shared development database is reachable and its migration status is reviewed. Dashboard sections mixing live API data and demonstration fixtures are listed in [QA and limitations](qa-and-limitations.md). `DOCUMENT.MD` describes the original assignment scope; it is a requirements document, not evidence that every requirement is complete.
