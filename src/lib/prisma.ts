import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const globalForPrisma = globalThis as typeof globalThis & {
  __stockpilotPrisma?: PrismaClient;
};

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required before accessing PostgreSQL.");
  }
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    }),
  });
}

export function getPrisma(): PrismaClient {
  if (!globalForPrisma.__stockpilotPrisma) {
    globalForPrisma.__stockpilotPrisma = createPrismaClient();
  }
  return globalForPrisma.__stockpilotPrisma;
}

/** Lazy view of the same singleton for existing `prisma.*` imports. */
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, property) {
    const client = getPrisma();
    const value = Reflect.get(client, property, client) as unknown;
    return typeof value === "function" ? value.bind(client) : value;
  },
});
