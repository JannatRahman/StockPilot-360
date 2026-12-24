# StockPilot 360

StockPilot 360 is a multi-tenant inventory and business intelligence SaaS application built as one Next.js App Router project. Frontend routes are in src/app, versioned Route Handlers are in src/app/api/v1, and planned backend modules are organized in src/server.

## Project map

- src/app/(marketing) and src/app/(auth): public and account page scaffolds.
- src/app/super-admin and src/app/dashboard: super-admin plus eight organization-role route groups.
- src/components: shared, marketing, dashboard-role, and business-module component areas.
- src/server: authentication integration placeholders, middleware boundaries, shared services, jobs, and domain-module areas.
- prisma: initial PostgreSQL tenancy/RBAC/inventory schema, seed organization, and migration directory.
- tests: unit, integration, tenant-isolation, workflow, and end-to-end test locations.
- docs: architecture, requirements, database, API, security, workflows, testing, and deployment notes.

Most new files are explicit scaffolds. Business behavior, authentication, OpenAPI, and test tooling configuration remain pending. The existing home page, health endpoint, architecture notes, schema, and Next.js configuration are preserved.

## Local development

Run npm run dev and open http://localhost:3000. The current environment is configured for offline npm use; this structure work did not install dependencies, configure authentication, or run migrations.
