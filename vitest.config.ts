import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/integration/finance/**/*.test.ts"],
    exclude: [
      "tests/unit/auth/auth.test.ts",
      "tests/unit/catalog/catalog.test.ts",
      "tests/unit/inventory/inventory-routes.test.ts",
      "tests/unit/inventory/inventory.test.ts",
      "tests/unit/inventory/low-stock.test.ts",
      "tests/unit/inventory/reservations.test.ts",
      "tests/unit/permissions/permissions.test.ts",
      "tests/unit/reports/inventory-reports.test.ts",
      "tests/unit/procurement/procurement.test.ts",
      "tests/unit/procurement/suppliers.test.ts",
      "tests/unit/sales/customers.test.ts",
      "tests/unit/sales/sales-orders.test.ts",
    ],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "server-only": path.resolve(__dirname, "tests/helpers/server-only.ts"),
    },
  },
});
