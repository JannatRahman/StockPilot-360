export interface ViewerAuditorPermissions {
  canViewInventory: boolean;
  canViewWarehouses: boolean;
  canViewProcurement: boolean;
  canViewSuppliers: boolean;
  canViewSupplierContacts: boolean;
  canViewSales: boolean;
  canViewCustomers: boolean;
  canViewCustomerContacts: boolean;
  canViewInventoryValuation: boolean;
  canViewPurchaseCosts: boolean;
  canViewCOGS: boolean;
  canViewGrossProfit: boolean;
  canViewSupplierPayables: boolean;
  canViewAuditLogs: boolean;
}

export type ViewerAuditorPermissionProfile = "operationsOnly" | "financeReview";

export const VIEWER_AUDITOR_PERMISSION_PROFILES: Record<
  ViewerAuditorPermissionProfile,
  ViewerAuditorPermissions
> = {
  operationsOnly: {
    canViewInventory: true,
    canViewWarehouses: true,
    canViewProcurement: true,
    canViewSuppliers: true,
    canViewSupplierContacts: false,
    canViewSales: true,
    canViewCustomers: true,
    canViewCustomerContacts: false,
    canViewInventoryValuation: false,
    canViewPurchaseCosts: false,
    canViewCOGS: false,
    canViewGrossProfit: false,
    canViewSupplierPayables: false,
    canViewAuditLogs: true,
  },
  financeReview: {
    canViewInventory: true,
    canViewWarehouses: true,
    canViewProcurement: true,
    canViewSuppliers: true,
    canViewSupplierContacts: false,
    canViewSales: true,
    canViewCustomers: true,
    canViewCustomerContacts: false,
    canViewInventoryValuation: true,
    canViewPurchaseCosts: true,
    canViewCOGS: true,
    canViewGrossProfit: true,
    canViewSupplierPayables: true,
    canViewAuditLogs: true,
  },
};
