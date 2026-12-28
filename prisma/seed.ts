import { getPrisma } from "@/server/shared/database/prisma";
import { seedCurrencies } from "./seeds/currencies.seed";
import { seedPermissions } from "./seeds/permissions.seed";

async function main() {
  const prisma = getPrisma();
  try {
    const currencies = await seedCurrencies(prisma);
    const permissions = await seedPermissions(prisma);
    console.log(
      `Seeded reference data idempotently: ${currencies} currencies, ${permissions} organization permissions.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
