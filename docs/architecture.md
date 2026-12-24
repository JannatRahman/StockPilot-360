# StockPilot 360 architecture

## Application boundaries

There is one Next.js application and one deployment unit. Server Components are the default for read-oriented UI. Client Components are reserved for interactive controls. REST endpoints use App Router Route Handlers below `/api/v1`; domain behavior belongs in `src/server/modules`, not route files. Route Handlers use native `Request` and `Response` APIs and are not cached by default in the installed Next.js version.

## Tenant model

Organizations are tenants in a shared PostgreSQL database. Every tenant-owned row carries `organizationId`. Resolve the active organization from a verified server-side session and membership; never trust a tenant identifier from a request as proof of access. Repositories must require tenant context and scope every read, update, and delete by it. Add database constraints and integration tests for tenant isolation as modules grow.

## Identity and authorization

Better Auth is the planned identity/session foundation. It is not installed or configured yet. Organization roles and permissions are separate application records. Authentication establishes identity; a server-side authorization check verifies organization membership, role, and permission for each protected operation. Proxy may provide navigation conveniences but is not an authorization boundary.

## Backend module shape

A module may add a route adapter, Zod request schema, service for business rules, repository for persistence, and focused domain types. Keep transactions around inventory-changing workflows and write a stock movement ledger alongside balance updates. Avoid generic abstractions until multiple modules need them.

## Planned platform choices

PostgreSQL and Prisma; Better Auth with database sessions; Zod; structured server logging; Vitest, React Testing Library, Playwright, and database-backed integration tests; OpenAPI documentation. External email and image providers remain optional adapters. Dependencies are not yet installed because npm is currently configured offline.

## Delivery sequence

1. Enable npm registry access in the environment and install compatible packages.
2. Add Prisma client/configuration and create the first migration against a development PostgreSQL database.
3. Integrate Better Auth and establish session-backed organization context.
4. Build one vertical slice (organization, product, stock movement) with tenant-isolation tests.
5. Add remaining operations, reporting, and API documentation as real workflows are implemented.
