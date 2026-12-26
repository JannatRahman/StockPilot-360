import type {ViewerAuditorPermissions} from "./permissions";

export interface ViewerRecord {
  id: string;
  type: string;
  date: string;
  status: string;
  [field: string]: string | number | undefined;
}

export const organization = {
  name: "Northstar Trading Co.",
  location: "Dhaka, Bangladesh",
};

export const viewerProfile = {
  name: "Maya Rahman",
  email: "maya.rahman@northstar.example",
  role: "Viewer / Auditor",
  organization: organization.name,
  status: "Active",
  joinedDate: "2024-08-12",
  phone: "+880 2 5550 0142",
};

export const products: ViewerRecord[] = [
  {id: "PRD-1001", type: "Electronics", name: "Wireless Barcode Scanner", sku: "SCN-2401", warehouse: "Central Distribution", warehouseCode: "WH-DHK-01", available: 126, reserved: 18, total: 144, reorderLevel: 40, status: "Healthy", date: "2026-12-24"},
  {id: "PRD-1002", type: "Electronics", name: "Thermal Label Printer", sku: "PRN-1802", warehouse: "Central Distribution", warehouseCode: "WH-DHK-01", available: 23, reserved: 7, total: 30, reorderLevel: 35, status: "Low stock", date: "2026-12-23"},
  {id: "PRD-1003", type: "Packaging", name: "Shipping Carton - Medium", sku: "PKG-0350", warehouse: "Central Distribution", warehouseCode: "WH-DHK-01", available: 780, reserved: 120, total: 900, reorderLevel: 250, status: "Healthy", date: "2026-12-22"},
  {id: "PRD-1004", type: "Office Supplies", name: "Thermal Label Roll", sku: "LBL-0450", warehouse: "Chattogram Hub", warehouseCode: "WH-CTG-02", available: 42, reserved: 10, total: 52, reorderLevel: 60, status: "Low stock", date: "2026-12-24"},
  {id: "PRD-1005", type: "Electronics", name: "Handheld Inventory Terminal", sku: "HHT-3100", warehouse: "Chattogram Hub", warehouseCode: "WH-CTG-02", available: 37, reserved: 5, total: 42, reorderLevel: 15, status: "Healthy", date: "2026-12-21"},
  {id: "PRD-1006", type: "Packaging", name: "Protective Mailer - Large", sku: "PKG-0810", warehouse: "Sylhet Storage", warehouseCode: "WH-SYL-03", available: 118, reserved: 24, total: 142, reorderLevel: 80, status: "Healthy", date: "2026-12-20"},
  {id: "PRD-1007", type: "Office Supplies", name: "Shipping Label Sheet", sku: "LBL-1200", warehouse: "Sylhet Storage", warehouseCode: "WH-SYL-03", available: 18, reserved: 3, total: 21, reorderLevel: 30, status: "Low stock", date: "2026-12-24"},
  {id: "PRD-1008", type: "Packaging", name: "Packing Tape - Clear", sku: "PKG-0220", warehouse: "Central Distribution", warehouseCode: "WH-DHK-01", available: 214, reserved: 32, total: 246, reorderLevel: 75, status: "Healthy", date: "2026-12-19"},
];

export const warehouses: ViewerRecord[] = [
  {id: "WH-DHK-01", code: "WH-DHK-01", type: "Distribution", name: "Central Distribution", location: "Dhaka", products: 4, stockUnits: 1320, capacity: 76, lowStockItems: 1, status: "Active", date: "2026-12-24"},
  {id: "WH-CTG-02", code: "WH-CTG-02", type: "Regional Hub", name: "Chattogram Hub", location: "Chattogram", products: 2, stockUnits: 94, capacity: 54, lowStockItems: 1, status: "Active", date: "2026-12-24"},
  {id: "WH-SYL-03", code: "WH-SYL-03", type: "Storage", name: "Sylhet Storage", location: "Sylhet", products: 2, stockUnits: 163, capacity: 38, lowStockItems: 1, status: "Active", date: "2026-12-24"},
];

export const movements: ViewerRecord[] = [
  {id: "MOV-8041", type: "Stock received", product: "Wireless Barcode Scanner", quantity: 48, source: "Acme Electronics", destination: "Central Distribution", reference: "GRN-2208", performedBy: "Farhan Ahmed", status: "Completed", date: "2026-12-24"},
  {id: "MOV-8038", type: "Stock adjustment", product: "Thermal Label Printer", quantity: -4, source: "Central Distribution", destination: "—", reference: "ADJ-0912", performedBy: "Nadia Islam", status: "Recorded", date: "2026-12-23", previousValue: "34 units", updatedValue: "30 units"},
  {id: "MOV-8032", type: "Transfer out", product: "Shipping Carton - Medium", quantity: -60, source: "Central Distribution", destination: "Chattogram Hub", reference: "TRF-1172", performedBy: "Rafiq Hasan", status: "Completed", date: "2026-12-22"},
  {id: "MOV-8029", type: "Transfer in", product: "Shipping Carton - Medium", quantity: 60, source: "Central Distribution", destination: "Chattogram Hub", reference: "TRF-1172", performedBy: "Rafiq Hasan", status: "Completed", date: "2026-12-22"},
  {id: "MOV-8021", type: "Customer return", product: "Handheld Inventory Terminal", quantity: 2, source: "Sales return", destination: "Chattogram Hub", reference: "RET-0681", performedBy: "Sara Khan", status: "Inspected", date: "2026-12-20"},
  {id: "MOV-8014", type: "Stock dispatched", product: "Shipping Carton - Medium", quantity: -35, source: "Central Distribution", destination: "Customer order", reference: "SO-5192", performedBy: "Farhan Ahmed", status: "Completed", date: "2026-12-18"},
];

export const stockCountResults: ViewerRecord[] = [
  {id: "CNT-4410", type: "Stock count", product: "Weekly cycle count", quantity: 12, source: "Central Distribution", destination: "—", reference: "CNT-4410", performedBy: "Nadia Islam", status: "Completed", date: "2026-12-17"},
];

export const procurementRecords: ViewerRecord[] = [
  {id: "PO-2208", type: "Purchase order", supplier: "Acme Electronics", product: "Wireless Barcode Scanner", warehouse: "Central Distribution", department: "Operations", requestedBy: "Nadia Islam", orderDate: "2026-12-16", expectedDate: "2026-12-24", total: 48, amount: 86400, status: "Received", date: "2026-12-24", contact: "procurement@acme.example"},
  {id: "GRN-2208", type: "Goods received", purchaseOrder: "PO-2208", supplier: "Acme Electronics", product: "Wireless Barcode Scanner", warehouse: "Central Distribution", department: "Operations", requestedBy: "Farhan Ahmed", orderDate: "2026-12-24", expectedDate: "2026-12-24", total: 48, amount: 86400, status: "Verified", date: "2026-12-24"},
  {id: "PO-2205", type: "Purchase order", supplier: "PackRight Ltd.", product: "Shipping Carton - Medium", warehouse: "Central Distribution", department: "Fulfillment", requestedBy: "Rafiq Hasan", orderDate: "2026-12-14", expectedDate: "2026-12-29", total: 500, amount: 42500, status: "In transit", date: "2026-12-22", contact: "orders@packright.example"},
  {id: "REQ-0981", type: "Requisition", supplier: "—", product: "Thermal Label Roll", warehouse: "Chattogram Hub", department: "Warehouse", requestedBy: "Sara Khan", orderDate: "2026-12-22", expectedDate: "—", total: 80, status: "Pending review", date: "2026-12-22"},
  {id: "PO-2199", type: "Purchase order", supplier: "LabelWorks", product: "Thermal Label Roll", warehouse: "Chattogram Hub", department: "Operations", requestedBy: "Nadia Islam", orderDate: "2026-12-10", expectedDate: "2026-12-19", total: 120, amount: 18600, status: "Received", date: "2026-12-19", contact: "hello@labelworks.example"},
  {id: "GRN-2199", type: "Goods received", purchaseOrder: "PO-2199", supplier: "LabelWorks", product: "Thermal Label Roll", warehouse: "Chattogram Hub", department: "Operations", requestedBy: "Farhan Ahmed", orderDate: "2026-12-19", expectedDate: "2026-12-19", total: 120, amount: 18600, status: "Verified", date: "2026-12-19"},
  {id: "PRET-0330", type: "Purchase return", purchaseOrder: "PO-2199", supplier: "LabelWorks", product: "Thermal Label Roll", warehouse: "Chattogram Hub", department: "Operations", requestedBy: "Nadia Islam", orderDate: "2026-12-18", expectedDate: "—", total: 4, status: "Completed", date: "2026-12-18", reason: "Packaging damage"},
  {id: "REQ-0974", type: "Requisition", supplier: "—", product: "Shipping Carton - Medium", warehouse: "Central Distribution", department: "Fulfillment", requestedBy: "Rafiq Hasan", orderDate: "2026-12-12", expectedDate: "—", total: 250, status: "Converted to PO", date: "2026-12-14"},
];

export const suppliers: ViewerRecord[] = [
  {id: "SUP-001", type: "Supplier", name: "Acme Electronics", code: "SUP-001", contact: "procurement@acme.example", purchaseOrders: 1, status: "Active", date: "2026-12-24"},
  {id: "SUP-002", type: "Supplier", name: "PackRight Ltd.", code: "SUP-002", contact: "orders@packright.example", purchaseOrders: 1, status: "Active", date: "2026-12-22"},
  {id: "SUP-003", type: "Supplier", name: "LabelWorks", code: "SUP-003", contact: "hello@labelworks.example", purchaseOrders: 1, status: "Active", date: "2026-12-19"},
];

export const salesRecords: ViewerRecord[] = [
  {id: "SO-5192", type: "Sales order", customer: "Harbor Retail Group", warehouse: "Central Distribution", orderDate: "2026-12-17", quantity: 35, fulfillment: "Dispatched", status: "Dispatched", date: "2026-12-18", revenue: 57750, contact: "receiving@harbor.example"},
  {id: "SO-5190", type: "Sales order", customer: "Greenline Supplies", warehouse: "Chattogram Hub", orderDate: "2026-12-19", quantity: 12, fulfillment: "Packing", status: "Processing", date: "2026-12-24", revenue: 34800, contact: "orders@greenline.example"},
  {id: "SO-5186", type: "Sales order", customer: "Metro Office Mart", warehouse: "Central Distribution", orderDate: "2026-12-14", quantity: 28, fulfillment: "Partially fulfilled", status: "Partially fulfilled", date: "2026-12-23", revenue: 44200, contact: "buying@metro.example"},
  {id: "FUL-5190", type: "Fulfillment", customer: "Greenline Supplies", warehouse: "Chattogram Hub", orderDate: "2026-12-24", quantity: 12, fulfilledQuantity: 8, outstandingQuantity: 4, fulfillment: "Picking complete", status: "In progress", date: "2026-12-24"},
  {id: "SRET-0681", type: "Sales return", customer: "Greenline Supplies", originalOrder: "SO-5190", warehouse: "Chattogram Hub", orderDate: "2026-12-20", quantity: 2, fulfillment: "Inspected", status: "Received", date: "2026-12-20", reason: "Item not required"},
  {id: "SO-5178", type: "Sales order", customer: "Harbor Retail Group", warehouse: "Central Distribution", orderDate: "2026-12-08", quantity: 15, fulfillment: "Confirmed", status: "Confirmed", date: "2026-12-09", revenue: 26300, contact: "receiving@harbor.example"},
  {id: "SO-5168", type: "Sales order", customer: "Greenline Supplies", warehouse: "Chattogram Hub", orderDate: "2026-12-25", quantity: 10, fulfillment: "Awaiting confirmation", status: "Pending", date: "2026-12-25", contact: "orders@greenline.example"},
  {id: "SO-5172", type: "Sales order", customer: "Metro Office Mart", warehouse: "Central Distribution", orderDate: "2026-12-04", quantity: 6, fulfillment: "Cancelled", status: "Cancelled", date: "2026-12-05", revenue: 0, contact: "buying@metro.example"},
];

export const customers: ViewerRecord[] = [
  {id: "CUS-201", type: "Customer", name: "Harbor Retail Group", contact: "receiving@harbor.example", totalOrders: 2, status: "Active", date: "2026-12-18"},
  {id: "CUS-202", type: "Customer", name: "Greenline Supplies", contact: "orders@greenline.example", totalOrders: 2, status: "Active", date: "2026-12-24"},
  {id: "CUS-203", type: "Customer", name: "Metro Office Mart", contact: "buying@metro.example", totalOrders: 2, status: "Active", date: "2026-12-23"},
];

export interface AuditLog extends ViewerRecord {
  user: string;
  role: string;
  module: string;
  action: string;
  description: string;
  ipAddress?: string;
  severity: string;
  reference: string;
  previousValue?: string;
  updatedValue?: string;
}

export const auditLogs: AuditLog[] = [
  {id: "AUD-93018", type: "Inventory", module: "Inventory", user: "Nadia Islam", role: "Inventory Manager", action: "Adjusted", description: "Recorded a cycle-count correction for Thermal Label Printer.", ipAddress: "203.0.113.18", severity: "Medium", reference: "ADJ-0912", previousValue: "34 units", updatedValue: "30 units", status: "Completed", date: "2026-12-23"},
  {id: "AUD-93014", type: "Procurement", module: "Procurement", user: "Farhan Ahmed", role: "Warehouse Manager", action: "Received", description: "Verified the goods receipt linked to purchase order PO-2208.", ipAddress: "203.0.113.42", severity: "Low", reference: "GRN-2208", status: "Completed", date: "2026-12-24"},
  {id: "AUD-93002", type: "Sales", module: "Sales", user: "Sara Khan", role: "Sales Manager", action: "Dispatched", description: "Marked sales order SO-5192 as dispatched.", ipAddress: "203.0.113.27", severity: "Low", reference: "SO-5192", status: "Completed", date: "2026-12-18"},
  {id: "AUD-92988", type: "Warehouses", module: "Warehouses", user: "Rafiq Hasan", role: "Warehouse Manager", action: "Transferred", description: "Recorded paired transfer movements between Dhaka and Chattogram.", ipAddress: "203.0.113.42", severity: "Low", reference: "TRF-1172", status: "Completed", date: "2026-12-22"},
  {id: "AUD-92961", type: "Authentication", module: "Authentication", user: "Maya Rahman", role: "Viewer / Auditor", action: "Login", description: "Signed in to review organizational reports.", severity: "Low", reference: "SES-7018", status: "Success", date: "2026-12-20"},
  {id: "AUD-92943", type: "Sales", module: "Sales", user: "Sara Khan", role: "Sales Manager", action: "Returned", description: "Recorded inspection of returned handheld inventory terminals.", ipAddress: "203.0.113.27", severity: "Medium", reference: "SRET-0681", status: "Completed", date: "2026-12-20"},
  {id: "AUD-92920", type: "Inventory", module: "Inventory", user: "Nadia Islam", role: "Inventory Manager", action: "Counted", description: "Completed the weekly stock count for Central Distribution.", ipAddress: "203.0.113.18", severity: "Low", reference: "CNT-4410", status: "Completed", date: "2026-12-17"},
  {id: "AUD-92897", type: "Authentication", module: "Authentication", user: "Rafiq Hasan", role: "Warehouse Manager", action: "Login failed", description: "A sign-in attempt was rejected due to an invalid password.", ipAddress: "203.0.113.42", severity: "High", reference: "AUTH-2281", status: "Failed", date: "2026-12-16"},
];

export const reportRecords: ViewerRecord[] = [
  {id: "RPT-INV-01", type: "Inventory summary", category: "Inventory", description: "On-hand, reserved, available, and reorder status by product.", period: "December 2026", status: "Available", date: "2026-12-24"},
  {id: "RPT-INV-02", type: "Stock movement", category: "Inventory", description: "Receipts, dispatches, transfers, adjustments, and returns.", period: "December 2026", status: "Available", date: "2026-12-24"},
  {id: "RPT-WH-01", type: "Warehouse performance", category: "Warehouses", description: "Stock distribution, capacity, and low-stock items by site.", warehouse: "Central Distribution", period: "December 2026", status: "Available", date: "2026-12-24"},
  {id: "RPT-WH-02", type: "Receiving and dispatch history", category: "Warehouses", description: "Recorded receiving and dispatch activity by warehouse.", warehouse: "Chattogram Hub", period: "December 2026", status: "Available", date: "2026-12-24"},
  {id: "RPT-PROC-01", type: "Purchase order summary", category: "Procurement", description: "Purchase orders and receipt progress by supplier.", period: "December 2026", status: "Available", date: "2026-12-24"},
  {id: "RPT-PROC-02", type: "Purchase returns", category: "Procurement", description: "Returned quantities, references, and recorded reasons.", period: "December 2026", status: "Available", date: "2026-12-18"},
  {id: "RPT-SALES-01", type: "Sales order summary", category: "Sales", description: "Order status and fulfillment progress by warehouse.", period: "December 2026", status: "Available", date: "2026-12-24"},
  {id: "RPT-SALES-02", type: "Sales returns", category: "Sales", description: "Returned quantities and inspection status by order.", period: "December 2026", status: "Available", date: "2026-12-20"},
  {id: "RPT-FIN-01", type: "Inventory valuation", category: "Financial", description: "FIFO and weighted-average inventory valuation.", period: "December 2026", status: "Permission required", date: "2026-12-24"},
  {id: "RPT-FIN-02", type: "Purchase costs and supplier payables", category: "Financial", description: "Purchase cost trends and outstanding invoices.", period: "December 2026", status: "Permission required", date: "2026-12-24"},
  {id: "RPT-FIN-03", type: "COGS and gross profit", category: "Financial", description: "Cost of goods sold and gross profit analysis.", period: "December 2026", status: "Permission required", date: "2026-12-24"},
];

export const financialSummary = {
  inventoryValuation: 2780810,
  fifoValuation: 2914000,
  weightedAverageValuation: 2780810,
  purchaseCosts: 147500,
  cogs: 97830,
  revenue: 163050,
  supplierPayables: 192600,
  paidInvoices: 293600,
  unpaidInvoices: 134600,
  partiallyPaidInvoices: 56300,
  overdueInvoices: 48200,
  warehouseValuations: [
    {warehouse: "Central Distribution", value: 1604400},
    {warehouse: "Chattogram Hub", value: 1110200},
    {warehouse: "Sylhet Storage", value: 66210},
  ],
};

export const financialBreakdown: ViewerRecord[] = [
  {id: "FIN-001", type: "Inventory valuation", product: "Wireless Barcode Scanner", warehouse: "Central Distribution", quantity: 144, value: 936000, status: "Valued", date: "2026-12-24"},
  {id: "FIN-002", type: "Inventory valuation", product: "Thermal Label Printer", warehouse: "Central Distribution", quantity: 30, value: 345000, status: "Valued", date: "2026-12-24"},
  {id: "FIN-003", type: "Inventory valuation", product: "Shipping Carton - Medium", warehouse: "Central Distribution", quantity: 900, value: 225000, status: "Valued", date: "2026-12-24"},
  {id: "FIN-004", type: "Inventory valuation", product: "Packing Tape - Clear", warehouse: "Central Distribution", quantity: 246, value: 98400, status: "Valued", date: "2026-12-24"},
  {id: "FIN-005", type: "Inventory valuation", product: "Thermal Label Roll", warehouse: "Chattogram Hub", quantity: 52, value: 18200, status: "Valued", date: "2026-12-24"},
  {id: "FIN-006", type: "Inventory valuation", product: "Handheld Inventory Terminal", warehouse: "Chattogram Hub", quantity: 42, value: 1092000, status: "Valued", date: "2026-12-24"},
  {id: "FIN-007", type: "Inventory valuation", product: "Protective Mailer - Large", warehouse: "Sylhet Storage", quantity: 142, value: 63900, status: "Valued", date: "2026-12-24"},
  {id: "FIN-008", type: "Inventory valuation", product: "Shipping Label Sheet", warehouse: "Sylhet Storage", quantity: 21, value: 2310, status: "Valued", date: "2026-12-24"},
  {id: "FIN-009", type: "Warehouse valuation", warehouse: "Central Distribution", value: 1604400, status: "Valued", date: "2026-12-24"},
  {id: "FIN-010", type: "Warehouse valuation", warehouse: "Chattogram Hub", value: 1110200, status: "Valued", date: "2026-12-24"},
  {id: "FIN-011", type: "Warehouse valuation", warehouse: "Sylhet Storage", value: 66210, status: "Valued", date: "2026-12-24"},
  {id: "FIN-012", type: "Purchase costs", supplier: "Acme Electronics", product: "Wireless Barcode Scanner", value: 86400, status: "Received", date: "2026-12-24"},
  {id: "FIN-013", type: "Purchase costs", supplier: "PackRight Ltd.", product: "Shipping Carton - Medium", value: 42500, status: "In transit", date: "2026-12-22"},
  {id: "FIN-014", type: "Purchase costs", supplier: "LabelWorks", product: "Thermal Label Roll", value: 18600, status: "Received", date: "2026-12-19"},
  {id: "FIN-015", type: "COGS", order: "SO-5192", product: "Shipping Carton - Medium", value: 34650, status: "Recorded", date: "2026-12-18"},
  {id: "FIN-016", type: "COGS", order: "SO-5190", product: "Inventory and packaging assortment", value: 20880, status: "Recorded", date: "2026-12-24"},
  {id: "FIN-017", type: "COGS", order: "SO-5186", product: "Office and packaging assortment", value: 26520, status: "Recorded", date: "2026-12-23"},
  {id: "FIN-018", type: "COGS", order: "SO-5178", product: "Handheld Inventory Terminal", value: 15780, status: "Recorded", date: "2026-12-09"},
  {id: "FIN-019", type: "Supplier payable", supplier: "Acme Electronics", invoice: "INV-4409", value: 86400, status: "Unpaid", date: "2026-12-24"},
  {id: "FIN-020", type: "Supplier payable", supplier: "PackRight Ltd.", invoice: "INV-4391", value: 58000, status: "Partially paid", date: "2026-12-22"},
  {id: "FIN-021", type: "Supplier payable", supplier: "LabelWorks", invoice: "INV-4372", value: 48200, status: "Overdue", date: "2026-12-19"},
  {id: "FIN-022", type: "Supplier payable", supplier: "Acme Electronics", invoice: "INV-4310", value: 293600, status: "Paid", date: "2026-12-12"},
];

export const monthlyFinancialTrends = [
  {month: "Jul", purchaseCosts: 15000, cogs: 10800, revenue: 18000},
  {month: "Aug", purchaseCosts: 18000, cogs: 12900, revenue: 21500},
  {month: "Sep", purchaseCosts: 21000, cogs: 14520, revenue: 24200},
  {month: "Oct", purchaseCosts: 23000, cogs: 16140, revenue: 26900},
  {month: "Nov", purchaseCosts: 30000, cogs: 18600, revenue: 31000},
  {month: "Dec", purchaseCosts: 40500, cogs: 24870, revenue: 41450},
];

export const profitabilityRecords = [
  {product: "Wireless Barcode Scanner", revenue: 70000, cogs: 42000},
  {product: "Handheld Inventory Terminal", revenue: 52000, cogs: 31200},
  {product: "Packaging and label assortment", revenue: 41050, cogs: 24630},
];

export const monthlyActivity = [
  {month: "Jul", inbound: 420, outbound: 310, purchases: 9, sales: 14},
  {month: "Aug", inbound: 510, outbound: 360, purchases: 11, sales: 16},
  {month: "Sep", inbound: 465, outbound: 390, purchases: 10, sales: 18},
  {month: "Oct", inbound: 590, outbound: 435, purchases: 13, sales: 21},
  {month: "Nov", inbound: 620, outbound: 480, purchases: 15, sales: 24},
  {month: "Dec", inbound: 548, outbound: 442, purchases: 12, sales: 22},
];

export const auditAlerts = [
  {module: "inventory", severity: "Medium", title: "Inventory adjustment recorded", description: "Thermal Label Printer count changed from 34 to 30 units.", date: "2026-12-23", demo: true},
  {module: "authentication", severity: "High", title: "Failed sign-in event", description: "One failed authentication event is present in demonstration data.", date: "2026-12-16", demo: true},
  {module: "procurement", severity: "Low", title: "Purchase delivery is in transit", description: "PO-2205 is awaiting its expected delivery date.", date: "2026-12-22", demo: true},
];

export function recordsForPage(
  page: string,
  permissions: ViewerAuditorPermissions,
): ViewerRecord[] {
  switch (page) {
    case "inventory":
      return permissions.canViewInventory ? [...products, ...movements] : [];
    case "warehouses":
      return permissions.canViewWarehouses ? [...warehouses, ...movements, ...stockCountResults] : [];
    case "procurement":
      if (!permissions.canViewProcurement) return [];
      return procurementRecords.map((record) => ({
        ...record,
        ...(permissions.canViewSuppliers ? {} : {supplier: undefined}),
        ...(permissions.canViewSuppliers && permissions.canViewSupplierContacts
          ? {}
          : {contact: undefined}),
        ...(permissions.canViewPurchaseCosts ? {} : {amount: undefined}),
      }));
    case "sales":
      if (!permissions.canViewSales) return [];
      return salesRecords.map((record) => ({
        ...record,
        ...(permissions.canViewCustomers ? {} : {customer: undefined}),
        ...(permissions.canViewCustomers && permissions.canViewCustomerContacts
          ? {}
          : {contact: undefined}),
        ...(permissions.canViewGrossProfit ? {} : {revenue: undefined}),
      }));
    case "activity":
      return permissions.canViewInventory ? movements : [];
    case "audit-logs":
      return permissions.canViewAuditLogs ? auditLogs : [];
    case "reports":
      return reportRecords.filter((record) => {
        if (record.category === "Financial") {
          return (
            (record.id === "RPT-FIN-01" && permissions.canViewInventoryValuation) ||
            (record.id === "RPT-FIN-02" && (permissions.canViewPurchaseCosts || permissions.canViewSupplierPayables)) ||
            (record.id === "RPT-FIN-03" && (permissions.canViewCOGS || permissions.canViewGrossProfit))
          );
        }
        if (record.category === "Inventory") return permissions.canViewInventory;
        if (record.category === "Warehouses") return permissions.canViewWarehouses;
        if (record.category === "Procurement") return permissions.canViewProcurement;
        return permissions.canViewSales;
      });
    case "financial-reports":
      return financialBreakdown.filter((record) => {
        if (record.type === "Inventory valuation" || record.type === "Warehouse valuation") return permissions.canViewInventoryValuation;
        if (record.type === "Purchase costs") return permissions.canViewPurchaseCosts;
        if (record.type === "COGS") return permissions.canViewCOGS;
        return permissions.canViewSupplierPayables;
      }).map((record) => ({
        ...record,
        ...((record.type === "Inventory valuation" || record.type === "Warehouse valuation") && !permissions.canViewInventoryValuation
          ? {value: undefined}
          : {}),
        ...(record.type === "Purchase costs" && !permissions.canViewPurchaseCosts
          ? {value: undefined}
          : {}),
        ...(record.type === "COGS" && !permissions.canViewCOGS
          ? {value: undefined}
          : {}),
        ...(record.type === "Supplier payable" && !permissions.canViewSupplierPayables
          ? {value: undefined}
          : {}),
      }));
    default:
      return [];
  }
}
