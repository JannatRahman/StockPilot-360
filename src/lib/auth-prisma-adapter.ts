import type { prismaAdapter } from "@better-auth/prisma-adapter";
import {
  assertStoredAuthUserName,
  AuthUserNameError,
} from "./auth-user-name.ts";

type PrismaAdapterFactory = ReturnType<typeof prismaAdapter>;
type BetterAuthAdapter = ReturnType<PrismaAdapterFactory>;
type TransactionAdapter = Omit<BetterAuthAdapter, "transaction">;
type PrismaAdapterOptions = Parameters<PrismaAdapterFactory>[0];
type FindOneInput = Parameters<TransactionAdapter["findOne"]>[0];
type FindManyInput = Parameters<TransactionAdapter["findMany"]>[0];
type UpdateInput = Parameters<TransactionAdapter["update"]>[0];
type UpdateManyInput = Parameters<TransactionAdapter["updateMany"]>[0];
type ConsumeOneInput = Parameters<TransactionAdapter["consumeOne"]>[0];
type IncrementOneInput = Parameters<TransactionAdapter["incrementOne"]>[0];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUserModel(model: string): boolean {
  return model === "user" || model === "users";
}

function isSessionModel(model: string): boolean {
  return model === "session" || model === "sessions";
}

function assertUserRecord(value: unknown, select?: string[]): void {
  if (!isRecord(value)) {
    throw new AuthUserNameError();
  }

  if (Object.hasOwn(value, "name")) {
    assertStoredAuthUserName(value.name);
    return;
  }

  if (!select || select.includes("name")) {
    throw new AuthUserNameError();
  }
}

function assertJoinedSessionUser(value: unknown): void {
  if (!isRecord(value) || !Object.hasOwn(value, "user")) {
    return;
  }

  if (value.user !== null && value.user !== undefined) {
    assertUserRecord(value.user);
  }
}

function assertModelResult(model: string, value: unknown, select?: string[]): void {
  if (value === null || value === undefined) {
    return;
  }

  if (isUserModel(model)) {
    assertUserRecord(value, select);
  } else if (isSessionModel(model)) {
    assertJoinedSessionUser(value);
  }
}

function assertUserWrite(model: string, data: unknown, requireName: boolean): void {
  if (!isUserModel(model)) {
    return;
  }

  if (!isRecord(data)) {
    throw new AuthUserNameError();
  }

  if (requireName || Object.hasOwn(data, "name")) {
    assertStoredAuthUserName(data.name);
  }
}

function guardAdapterMethods(adapter: TransactionAdapter): TransactionAdapter {
  return {
    ...adapter,
    // Match Better Auth's adapter generic so returned records keep their caller type.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async create<T extends Record<string, any>, R = T>(data: {
      model: string;
      data: Omit<T, "id">;
      select?: string[];
      forceAllowId?: boolean;
    }) {
      assertUserWrite(data.model, data.data, true);
      const result = await adapter.create<T, R>(data);
      assertModelResult(data.model, result, data.select);
      return result;
    },
    async findOne<T>(data: FindOneInput) {
      const result = await adapter.findOne<T>(data);
      assertModelResult(data.model, result, data.select);
      return result;
    },
    async findMany<T>(data: FindManyInput) {
      const results = await adapter.findMany<T>(data);
      for (const result of results) {
        assertModelResult(data.model, result, data.select);
      }
      return results;
    },
    async update<T>(data: UpdateInput) {
      assertUserWrite(data.model, data.update, false);
      const result = await adapter.update<T>(data);
      assertModelResult(data.model, result);
      return result;
    },
    async updateMany(data: UpdateManyInput) {
      assertUserWrite(data.model, data.update, false);
      return adapter.updateMany(data);
    },
    async consumeOne<T>(data: ConsumeOneInput) {
      const result = await adapter.consumeOne<T>(data);
      assertModelResult(data.model, result);
      return result;
    },
    async incrementOne<T>(data: IncrementOneInput) {
      const result = await adapter.incrementOne<T>(data);
      assertModelResult(data.model, result);
      return result;
    },
  };
}

function guardAdapter(adapter: BetterAuthAdapter): BetterAuthAdapter {
  return {
    ...guardAdapterMethods(adapter),
    transaction: (callback) =>
      adapter.transaction((transaction) =>
        callback(guardAdapterMethods(transaction)),
      ),
  };
}

export function guardPrismaAdapterFactory(
  factory: PrismaAdapterFactory,
): PrismaAdapterFactory {
  return (options: PrismaAdapterOptions) => guardAdapter(factory(options));
}
