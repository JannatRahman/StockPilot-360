import type {
  FinanceInventoryAvailability,
  FinanceProduct,
  FinancePurchaseTx,
  FinanceSaleTx,
  FinanceSupplier,
  FinanceSupplierInvoice,
  FinanceSupplierPayment,
  FinanceWarehouse,
} from "./types";

export const FINANCE_REFERENCE_DATE = "2026-12-26";

export const MOCK_FINANCE_PRODUCTS: FinanceProduct[] = [
  { id: "fp-1", sku: "SKU-1001", name: "Zebra DS3678 Wireless Scanner", category: "Electronics", unitOfMeasurement: "Unit" },
  { id: "fp-2", sku: "SKU-4012", name: "Industrial Pallet Wrap 18in", category: "Packaging", unitOfMeasurement: "Case" },
  { id: "fp-3", sku: "SKU-2045", name: "Thermal Shipping Labels (4x6)", category: "Labels", unitOfMeasurement: "Roll" },
  { id: "fp-4", sku: "SKU-3090", name: "FlowTech Dock Leveler Valve", category: "Hardware", unitOfMeasurement: "Unit" },
  { id: "fp-5", sku: "SKU-5011", name: "CryoSafe Insulated Cold Liner", category: "Cold Chain", unitOfMeasurement: "Pack" },
  { id: "fp-6", sku: "SKU-4088", name: "Heavy-Duty Corrugated Cartons", category: "Packaging", unitOfMeasurement: "Bundle" },
];

export const MOCK_FINANCE_WAREHOUSES: FinanceWarehouse[] = [
  { id: "fw-dhk", code: "DHK-01", name: "Dhaka Central Hub", location: "Tejgaon, Dhaka" },
  { id: "fw-ctg", code: "CTG-02", name: "Chattogram Port Depot", location: "Agrabad, Chattogram" },
  { id: "fw-syl", code: "SYL-03", name: "Sylhet Regional Annex", location: "Sylhet" },
];

export const MOCK_FINANCE_SUPPLIERS: FinanceSupplier[] = [
  {
    id: "fs-1",
    code: "SUP-201",
    name: "Apex Tech Imports Ltd.",
    contactPerson: "Tariq Rahman",
    email: "billing@apextech.example.com",
    phone: "+880 1711-004411",
    paymentTerms: "Net 30",
  },
  {
    id: "fs-2",
    code: "SUP-202",
    name: "Bengal Packaging Mills",
    contactPerson: "Farhana Kabir",
    email: "accounts@bengalpack.example.com",
    phone: "+880 1819-223344",
    paymentTerms: "Net 15",
  },
  {
    id: "fs-3",
    code: "SUP-203",
    name: "Delta Industrial Valves",
    contactPerson: "Kamrul Hasan",
    email: "ar@deltavalves.example.com",
    phone: "+880 1911-556677",
    paymentTerms: "Net 30",
  },
  {
    id: "fs-4",
    code: "SUP-204",
    name: "CryoLine Cold Systems",
    contactPerson: "Nusrat Jahan",
    email: "finance@cryoline.example.com",
    phone: "+880 1611-889900",
    paymentTerms: "Net 45",
  },
];

// Chronological purchases forming FIFO cost layers and WAC pools
export const MOCK_FINANCE_PURCHASES: FinancePurchaseTx[] = [
  { id: "p-1", poNumber: "PO-2026-701", supplierId: "fs-1", productId: "fp-1", warehouseId: "fw-dhk", quantity: 40, unitCostMinor: 2800000, purchaseDate: "2026-10-05", status: "Received" },
  { id: "p-2", poNumber: "PO-2026-745", supplierId: "fs-1", productId: "fp-1", warehouseId: "fw-dhk", quantity: 30, unitCostMinor: 3100000, purchaseDate: "2026-12-02", status: "Received" },
  { id: "p-3", poNumber: "PO-2026-710", supplierId: "fs-2", productId: "fp-2", warehouseId: "fw-dhk", quantity: 100, unitCostMinor: 420000, purchaseDate: "2026-10-18", status: "Received" },
  { id: "p-4", poNumber: "PO-2026-768", supplierId: "fs-2", productId: "fp-2", warehouseId: "fw-dhk", quantity: 80, unitCostMinor: 460000, purchaseDate: "2026-12-10", status: "Received" },
  { id: "p-5", poNumber: "PO-2026-718", supplierId: "fs-2", productId: "fp-3", warehouseId: "fw-ctg", quantity: 200, unitCostMinor: 150000, purchaseDate: "2026-11-02", status: "Received" },
  { id: "p-6", poNumber: "PO-2026-782", supplierId: "fs-2", productId: "fp-3", warehouseId: "fw-ctg", quantity: 150, unitCostMinor: 168000, purchaseDate: "2026-12-14", status: "Received" },
  { id: "p-7", poNumber: "PO-2026-725", supplierId: "fs-3", productId: "fp-4", warehouseId: "fw-ctg", quantity: 25, unitCostMinor: 950000, purchaseDate: "2026-11-11", status: "Received" },
  { id: "p-8", poNumber: "PO-2026-790", supplierId: "fs-3", productId: "fp-4", warehouseId: "fw-ctg", quantity: 20, unitCostMinor: 1040000, purchaseDate: "2026-12-18", status: "Received" },
  { id: "p-9", poNumber: "PO-2026-732", supplierId: "fs-4", productId: "fp-5", warehouseId: "fw-syl", quantity: 80, unitCostMinor: 240000, purchaseDate: "2026-11-16", status: "Received" },
  { id: "p-10", poNumber: "PO-2026-795", supplierId: "fs-4", productId: "fp-5", warehouseId: "fw-syl", quantity: 60, unitCostMinor: 255000, purchaseDate: "2026-12-20", status: "Received" },
  { id: "p-11", poNumber: "PO-2026-750", supplierId: "fs-2", productId: "fp-6", warehouseId: "fw-dhk", quantity: 120, unitCostMinor: 380000, purchaseDate: "2026-11-24", status: "Received" },
  { id: "p-12", poNumber: "PO-2026-802", supplierId: "fs-2", productId: "fp-6", warehouseId: "fw-dhk", quantity: 80, unitCostMinor: 365000, purchaseDate: "2026-12-22", status: "Received" },
];

export const MOCK_FINANCE_SALES: FinanceSaleTx[] = [
  { id: "s-1", orderNumber: "SO-2026-301", customerName: "Padma Retail Group", productId: "fp-1", warehouseId: "fw-dhk", quantity: 22, unitSellingPriceMinor: 3950000, saleDate: "2026-11-12" },
  { id: "s-2", orderNumber: "SO-2026-334", customerName: "Meghna Logistics", productId: "fp-1", warehouseId: "fw-dhk", quantity: 24, unitSellingPriceMinor: 4100000, saleDate: "2026-12-16" },
  { id: "s-3", orderNumber: "SO-2026-308", customerName: "Jamuna Traders", productId: "fp-2", warehouseId: "fw-dhk", quantity: 75, unitSellingPriceMinor: 610000, saleDate: "2026-11-20" },
  { id: "s-4", orderNumber: "SO-2026-341", customerName: "Padma Retail Group", productId: "fp-2", warehouseId: "fw-dhk", quantity: 50, unitSellingPriceMinor: 630000, saleDate: "2026-12-19" },
  { id: "s-5", orderNumber: "SO-2026-315", customerName: "Karnaphuli Cold Chain", productId: "fp-3", warehouseId: "fw-ctg", quantity: 140, unitSellingPriceMinor: 225000, saleDate: "2026-11-28" },
  { id: "s-6", orderNumber: "SO-2026-348", customerName: "Meghna Logistics", productId: "fp-3", warehouseId: "fw-ctg", quantity: 90, unitSellingPriceMinor: 235000, saleDate: "2026-12-21" },
  { id: "s-7", orderNumber: "SO-2026-322", customerName: "Chattogram Port Ops", productId: "fp-4", warehouseId: "fw-ctg", quantity: 18, unitSellingPriceMinor: 1380000, saleDate: "2026-12-06" },
  { id: "s-8", orderNumber: "SO-2026-352", customerName: "Karnaphuli Cold Chain", productId: "fp-4", warehouseId: "fw-ctg", quantity: 12, unitSellingPriceMinor: 1420000, saleDate: "2026-12-23" },
  { id: "s-9", orderNumber: "SO-2026-329", customerName: "Sylhet Tea Exports", productId: "fp-5", warehouseId: "fw-syl", quantity: 55, unitSellingPriceMinor: 345000, saleDate: "2026-12-09" },
  { id: "s-10", orderNumber: "SO-2026-355", customerName: "Sylhet Tea Exports", productId: "fp-5", warehouseId: "fw-syl", quantity: 35, unitSellingPriceMinor: 355000, saleDate: "2026-12-24" },
  { id: "s-11", orderNumber: "SO-2026-336", customerName: "Jamuna Traders", productId: "fp-6", warehouseId: "fw-dhk", quantity: 95, unitSellingPriceMinor: 510000, saleDate: "2026-12-15" },
];

export const MOCK_FINANCE_AVAILABILITY: FinanceInventoryAvailability[] = [
  { productId: "fp-1", warehouseId: "fw-dhk", reservedQty: 4, nonSellableQty: 1, lastUpdated: "2026-12-24" },
  { productId: "fp-2", warehouseId: "fw-dhk", reservedQty: 12, nonSellableQty: 3, lastUpdated: "2026-12-24" },
  { productId: "fp-3", warehouseId: "fw-ctg", reservedQty: 20, nonSellableQty: 2, lastUpdated: "2026-12-23" },
  { productId: "fp-4", warehouseId: "fw-ctg", reservedQty: 3, nonSellableQty: 0, lastUpdated: "2026-12-23" },
  { productId: "fp-5", warehouseId: "fw-syl", reservedQty: 8, nonSellableQty: 2, lastUpdated: "2026-12-24" },
  { productId: "fp-6", warehouseId: "fw-dhk", reservedQty: 15, nonSellableQty: 0, lastUpdated: "2026-12-22" },
];

export const MOCK_FINANCE_INVOICES: FinanceSupplierInvoice[] = [
  { id: "inv-1", invoiceNumber: "INV-AT-1042", poNumber: "PO-2026-701", supplierId: "fs-1", invoiceDate: "2026-10-06", dueDate: "2026-11-05", amountMinor: 112000000 },
  { id: "inv-2", invoiceNumber: "INV-AT-1188", poNumber: "PO-2026-745", supplierId: "fs-1", invoiceDate: "2026-12-03", dueDate: "2027-01-02", amountMinor: 93000000 },
  { id: "inv-3", invoiceNumber: "INV-BP-4012", poNumber: "PO-2026-768", supplierId: "fs-2", invoiceDate: "2026-12-10", dueDate: "2026-12-25", amountMinor: 36800000 },
  { id: "inv-4", invoiceNumber: "INV-BP-4089", poNumber: "PO-2026-782", supplierId: "fs-2", invoiceDate: "2026-12-15", dueDate: "2026-12-30", amountMinor: 25200000 },
  { id: "inv-5", invoiceNumber: "INV-DV-901", poNumber: "PO-2026-725", supplierId: "fs-3", invoiceDate: "2026-11-12", dueDate: "2026-12-12", amountMinor: 23750000 },
  { id: "inv-6", invoiceNumber: "INV-DV-944", poNumber: "PO-2026-790", supplierId: "fs-3", invoiceDate: "2026-12-19", dueDate: "2027-01-18", amountMinor: 20800000 },
  { id: "inv-7", invoiceNumber: "INV-CL-308", poNumber: "PO-2026-795", supplierId: "fs-4", invoiceDate: "2026-12-20", dueDate: "2027-02-03", amountMinor: 15300000 },
];

export const MOCK_FINANCE_PAYMENTS: FinanceSupplierPayment[] = [
  { id: "pay-1", paymentNumber: "PAY-2026-501", invoiceId: "inv-1", supplierId: "fs-1", paymentDate: "2026-10-28", amountMinor: 112000000, method: "RTGS", reference: "RTGS-884102", status: "Cleared" },
  { id: "pay-2", paymentNumber: "PAY-2026-518", invoiceId: "inv-2", supplierId: "fs-1", paymentDate: "2026-12-15", amountMinor: 50000000, method: "Bank Transfer (BEFTN)", reference: "BEFTN-22019", status: "Cleared" },
  { id: "pay-3", paymentNumber: "PAY-2026-524", invoiceId: "inv-3", supplierId: "fs-2", paymentDate: "2026-12-18", amountMinor: 15000000, method: "Bank Transfer (BEFTN)", reference: "BEFTN-22984", status: "Cleared" },
  { id: "pay-4", paymentNumber: "PAY-2026-530", invoiceId: "inv-5", supplierId: "fs-3", paymentDate: "2026-12-01", amountMinor: 10000000, method: "Corporate Cheque", reference: "CHQ-440192", status: "Cleared" },
];
