import "server-only";

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { guardPrismaAdapterFactory } from "./auth-prisma-adapter";
import {
  normalizeAuthUserName,
  resolveGoogleDisplayName,
} from "./auth-user-name";
import { prisma } from "./prisma";

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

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
          }) => ({
            name: resolveGoogleDisplayName(profile),
          }),
        },
      }
    : {};

export const auth = betterAuth({
  database: guardPrismaAdapterFactory(
    prismaAdapter(prisma, {
      provider: "postgresql",
    }),
  ),
  emailAndPassword: {
    enabled: true,
  },
  socialProviders,
  databaseHooks: {
    user: {
      create: {
        before: async (user) => ({
          data: {
            ...user,
            name: normalizeAuthUserName(user.name),
          },
        }),
      },
      update: {
        before: async (user) => {
          if (!Object.hasOwn(user, "name")) {
            return;
          }

          return {
            data: {
              ...user,
              name: normalizeAuthUserName(user.name),
            },
          };
        },
      },
    },
  },
});
