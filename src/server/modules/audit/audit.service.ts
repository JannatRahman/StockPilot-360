import type { PaginatedResult, PaginationParams } from "../../../types/api.ts";
import type { TransactionClient } from "../../shared/transactions/index.ts";
import { createPaginatedResult } from "../../shared/utils/pagination.ts";

export interface RecordAuditLogInput {
  organizationId: string;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}

export interface AuditLogWriter {
  auditLog: {
    create(args: {
      data: {
        organizationId: string;
        actorUserId: string | null;
        action: string;
        entityType: string;
        entityId: string;
        metadata?: unknown;
      };
    }): Promise<{ id: string }>;
  };
}

export interface AuditLogListQuery extends PaginationParams {
  action?: string;
  entityType?: string;
  entityId?: string;
}

/**
 * Writes a tenant-scoped audit log record inside the caller's transaction.
 */
export async function recordAuditLog(
  db: TransactionClient | AuditLogWriter,
  input: RecordAuditLogInput,
): Promise<void> {
  await (db as AuditLogWriter).auditLog.create({
    data: {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
    },
  });
}

export async function listOrganizationAuditLogs(
  organizationId: string,
  query: AuditLogListQuery,
): Promise<
  PaginatedResult<{
    id: string;
    organizationId: string;
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadata: unknown;
    createdAt: Date;
    actor: { id: string; name: string | null; email: string } | null;
  }>
> {
  const { prisma } = await import("../../shared/database/prisma.ts");

  const where = {
    organizationId,
    ...(query.action ? { action: query.action } : {}),
    ...(query.entityType ? { entityType: query.entityType } : {}),
    ...(query.entityId ? { entityId: query.entityId } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: query.skip,
      take: query.take,
      include: {
        actor: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    }),
    prisma.auditLog.count({ where }),
  ]);

  return createPaginatedResult(items, total, query);
}
