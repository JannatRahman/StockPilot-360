# Database schema notes

## Current source of truth

The current Prisma schema is `prisma/schema.prisma`, configured by `prisma.config.ts` for PostgreSQL. It defines identity and organization membership/RBAC, catalog and inventory, procurement, sales, supplier, and financial entities. The schema has evolved beyond the original foundation described by early project notes; use the Prisma schema and active migration history when checking current fields and relations.

Tenant-owned records generally carry `organizationId`; tenant-scoped service queries must authorize and scope access to that organization. Inventory workflows coordinate stock balances with movement records, while costing and financial records provide separate valuation/accounting history.

## Migrations and local use

`prisma/migrations/` is the active Prisma migration directory. Older migration SQL and rollout history are retained in `prisma/migrations-archive/` and are not the active migration path. Set `DATABASE_URL` before running Prisma commands. For setup and safe local commands, see [setup.md](setup.md).

The repository includes seed files in `prisma/seeds/` and `prisma/seed.ts`; a seed command is not currently declared in `package.json`. No live database migration was executed as part of the documentation review.

## Design and implementation caveat

The schema alone does not prove that a UI workflow is implemented, persisted, tenant-safe, or tested. Check the matching route, service, and QA evidence. In particular, GRN-to-FIFO posting is blocked pending the purchase-order currency contract; see [qa-and-limitations.md](qa-and-limitations.md).
