# Initial data model

The Prisma schema is the source for the foundational organization, membership, RBAC, product, warehouse, inventory balance, and stock movement model. Tenant-owned records include `organizationId`; compound keys support tenant-scoped lookup and prevent duplicate tenant-local identifiers.

`StockMovement` is an append-oriented ledger. Inventory-changing use cases should create movement records and update `InventoryBalance` within one database transaction. The initial schema intentionally does not model purchasing, orders, billing, or financial accounting yet.

Generate an ERD from the schema after Prisma CLI is installed and the first migration is reviewed against a development PostgreSQL instance.
