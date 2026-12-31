# StockPilot 360

StockPilot 360 is a multi-tenant inventory and operations application for organizations managing products, warehouses, purchasing, sales, and financial reporting. This repository contains a Next.js App Router application with organization-scoped APIs and role-oriented dashboards. Dashboard sections have mixed implementation status; see [known limitations and QA](docs/qa-and-limitations.md) before treating a screen as a persisted workflow.

## Implemented areas

- Authentication and organization membership, roles, permissions, invitations, and organization-scoped APIs.
- Product and category catalog, warehouse and inventory balances, stock movements, adjustments, and low-stock reporting.
- Suppliers, purchase requisitions, purchase orders, goods received notes, sales orders, reservations, and fulfillment workflows.
- Finance services and APIs for FIFO layers, landed costs, COGS, accounts payable, supplier invoices/payments, and financial reports.
- Role-oriented dashboards for owners, administrators, inventory, warehouse, procurement, sales, finance, auditors, and platform administration.

Some dashboard cards, charts, and legacy tables still use browser-only demonstration fixtures; this is called out in the relevant screens and summarized in [known limitations](docs/qa-and-limitations.md).

## Technology

Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, PostgreSQL, Prisma 7, Better Auth, Zod, Vitest, and Stripe integrations. Exact dependency versions are in `package.json` and `package-lock.json`.

## Setup

See [local setup](docs/setup.md) for prerequisites, environment variables, database commands, and available npm scripts. The minimum local start is:

```bash
npm ci
copy .env.example .env
# Fill required values in .env, including DATABASE_URL and BETTER_AUTH_SECRET.
npx prisma generate
npm run dev
```

Then open `http://localhost:3000`. Database schema and migration guidance are in [database-schema.md](docs/database-schema.md). Seed scripts are under `prisma/seeds/`; the current package scripts do not expose a seed command.

## Documentation

- [Setup](docs/setup.md)
- [Architecture](docs/architecture.md)
- [API overview](docs/api.md)
- [QA evidence and known limitations](docs/qa-and-limitations.md)
- [Assignment master document](DOCUMENT.MD)
- [Database schema notes](docs/database-schema.md)
- [Financial design notes](docs/phase-5f-1-financial-design.md)

## Verification status

Current verification: Vitest **323/323** and Node **80/80** passed; `tsc --noEmit` passed; ESLint reported **0 errors and 38 warnings**. An isolated production build using Next.js Webpack completed successfully; the existing `.next` directory was preserved. The configured Turbopack path was not verified in the isolated copy because it rejected the external dependency junction. See [QA evidence](docs/qa-and-limitations.md) for scope and remaining deployment blockers.

## Assignment evidence still needed

The repository does not currently provide confirmed team/member contribution details, a live deployment URL, or a curated set of final screenshots. Add those only from verified submission evidence. `DOCUMENT.MD` remains the supplied assignment document and contains broader requirement and reporting templates.
