import type { StockBatch } from "@/types/inventory-manager";

export const INITIAL_STOCK_BATCHES: StockBatch[] = [
  { id: "bat-1", batchNumber: "BCH-2026-5501A", productId: "prod-5", warehouseId: "wh-sea", quantity: 80, manufacturedAt: "2026-06-15", expiryDate: "2027-06-15" },
  { id: "bat-2", batchNumber: "BCH-2026-5501B", productId: "prod-5", warehouseId: "wh-sea", quantity: 63, manufacturedAt: "2026-01-12", expiryDate: "2027-01-12" },
  { id: "bat-3", batchNumber: "BCH-2025-5501X", productId: "prod-5", warehouseId: "wh-sea", quantity: 12, manufacturedAt: "2025-12-01", expiryDate: "2026-12-10" },
  { id: "bat-4", batchNumber: "BCH-2026-5501C", productId: "prod-5", warehouseId: "wh-chi", quantity: 120, manufacturedAt: "2026-09-01", expiryDate: "2027-09-01" },
  { id: "bat-5", batchNumber: "BCH-2026-1044A", productId: "prod-7", warehouseId: "wh-sea", quantity: 40, manufacturedAt: "2026-07-01", expiryDate: "2027-07-01" },
  { id: "bat-6", batchNumber: "BCH-2026-1044B", productId: "prod-7", warehouseId: "wh-sea", quantity: 18, manufacturedAt: "2026-01-18", expiryDate: "2027-01-15" },
  { id: "bat-7", batchNumber: "BCH-2025-1044X", productId: "prod-7", warehouseId: "wh-sea", quantity: 6, manufacturedAt: "2025-11-15", expiryDate: "2026-12-01" },
  { id: "bat-8", batchNumber: "BCH-2026-5588A", productId: "prod-16", warehouseId: "wh-sea", quantity: 26, manufacturedAt: "2026-05-10", expiryDate: "2027-05-10" },
  { id: "bat-9", batchNumber: "BCH-2025-5588X", productId: "prod-16", warehouseId: "wh-sea", quantity: 10, manufacturedAt: "2025-10-15", expiryDate: "2026-11-20" },
  { id: "bat-10", batchNumber: "BCH-2026-5520A", productId: "prod-11", warehouseId: "wh-sea", quantity: 52, manufacturedAt: "2026-08-20", expiryDate: "2028-08-20" },
  { id: "bat-11", batchNumber: "BCH-2026-5520B", productId: "prod-11", warehouseId: "wh-sea", quantity: 14, manufacturedAt: "2026-01-05", expiryDate: "2027-01-06" },
  { id: "bat-12", batchNumber: "BCH-2026-5501D", productId: "prod-5", warehouseId: "wh-chi", quantity: 22, manufacturedAt: "2026-01-08", expiryDate: "2027-01-09" },
];
