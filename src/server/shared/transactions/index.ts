import type { Prisma } from "../../../generated/prisma-client/client.ts";

export type TransactionClient = Prisma.TransactionClient;

export interface TransactionOptions {
  maxWait?: number;
  timeout?: number;
  isolationLevel?: Prisma.TransactionIsolationLevel;
  maxRetries?: number;
}

export interface TransactionRunner {
  $transaction<T>(
    fn: (tx: TransactionClient) => Promise<T>,
    options?: {
      maxWait?: number;
      timeout?: number;
      isolationLevel?: Prisma.TransactionIsolationLevel;
    },
  ): Promise<T>;
}

export function isRetryableTransactionError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const candidate = error as { code?: unknown; message?: unknown };
  if (candidate.code === "P2034" || candidate.code === "40001") {
    return true;
  }

  return (
    typeof candidate.message === "string" &&
    candidate.message.includes("could not serialize access")
  );
}

/**
 * Executes a callback inside a Prisma transaction with optional serialization retries.
 */
export async function runInTransactionWithRunner<T>(
  runner: TransactionRunner,
  fn: (tx: TransactionClient) => Promise<T>,
  options?: TransactionOptions,
): Promise<T> {
  const maxRetries = Math.max(0, options?.maxRetries ?? 0);
  const prismaOptions = {
    ...(options?.maxWait !== undefined ? { maxWait: options.maxWait } : {}),
    ...(options?.timeout !== undefined ? { timeout: options.timeout } : {}),
    ...(options?.isolationLevel !== undefined
      ? { isolationLevel: options.isolationLevel }
      : {}),
  };

  let attempt = 0;
  while (true) {
    try {
      return await runner.$transaction(fn, prismaOptions);
    } catch (error) {
      if (attempt < maxRetries && isRetryableTransactionError(error)) {
        attempt += 1;
        continue;
      }
      throw error;
    }
  }
}

export async function runInTransaction<T>(
  fn: (tx: TransactionClient) => Promise<T>,
  options?: TransactionOptions,
): Promise<T> {
  const { prisma } = await import("../database/prisma.ts");
  return runInTransactionWithRunner(prisma, fn, options);
}
