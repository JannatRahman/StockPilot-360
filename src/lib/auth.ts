import "server-only";

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { guardPrismaAdapterFactory } from "./auth-prisma-adapter";
import {
  normalizeAuthUserName,
  resolveGoogleDisplayName,
} from "./auth-user-name";
import { getPrisma } from "@/server/shared/database/prisma";

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;
const databaseAdapter = process.env.DATABASE_URL
  ? guardPrismaAdapterFactory(
      prismaAdapter(getPrisma(), { provider: "postgresql" }),
    )
  : undefined;

const socialProviders =
  googleClientId && googleClientSecret
    ? {
        google: {
          clientId: googleClientId,
          clientSecret: googleClientSecret,
          mapProfileToUser: (profile: {
            name?: unknown;
            given_name?: unknown;
            family_name?: unknown;
          }) => ({ name: resolveGoogleDisplayName(profile) }),
        },
      }
    : {};

export const auth = betterAuth({
  ...(databaseAdapter ? { database: databaseAdapter } : {}),
  baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
  secret: process.env.BETTER_AUTH_SECRET,
  emailAndPassword: { enabled: true },
  socialProviders,
  databaseHooks: {
    user: {
      create: {
        before: async (user) => ({
          data: { ...user, name: normalizeAuthUserName(user.name) },
        }),
      },
      update: {
        before: async (user) => {
          if (!Object.hasOwn(user, "name")) return;
          return { data: { ...user, name: normalizeAuthUserName(user.name) } };
        },
      },
    },
  },
});
