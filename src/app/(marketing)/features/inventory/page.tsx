"use client";


import FeaturePageLayout from "@/components/marketing/FeatureLayout";
import {
  Boxes,
  Barcode,
  BellRing,
  ClipboardList,
  PackageSearch,
  RefreshCw,
  ScanLine,
  Tags,
} from "lucide-react";

export default function InventoryPage() {
  return (
    <FeaturePageLayout
      eyebrow="Inventory Management"
      title="Know what you have. Know what you need."
      description="Manage your product catalog, monitor stock levels and track inventory movements from one organized workspace. Get better visibility into your inventory and make more informed decisions."
      icon={Boxes}
      previewTitle="Inventory Overview"
      previewSubtitle="Product and stock summary"
      stats={[
        { label: "Total Products", value: "1,284", change: "Across categories" },
        { label: "In Stock", value: "1,102", change: "Available items" },
        { label: "Low Stock", value: "38", change: "Needs attention" },
        { label: "Out of Stock", value: "12", change: "Review required" },
      ]}
      previewRows={[
        { name: "Wireless Headphones", detail: "SKU: WH-2048 · 12 units", status: "Low stock" },
        { name: "Office Chair", detail: "SKU: OC-1032 · 85 units", status: "In stock" },
        { name: "USB-C Hub", detail: "SKU: HUB-091 · 0 units", status: "Out of stock" },
      ]}
      capabilities={[
        {
          icon: PackageSearch,
          title: "Product Catalog",
          description: "Organize products with names, SKUs, categories, descriptions and other important product details.",
        },
        {
          icon: Barcode,
          title: "SKU & Barcode Management",
          description: "Identify products using unique SKUs and barcode-based workflows for easier product handling.",
        },
        {
          icon: ScanLine,
          title: "Stock Tracking",
          description: "Monitor available quantities and keep track of inventory changes across your operations.",
        },
        {
          icon: BellRing,
          title: "Low-stock Alerts",
          description: "Set stock thresholds and identify products that need replenishment before they run out.",
        },
        {
          icon: ClipboardList,
          title: "Movement History",
          description: "Review stock movements and understand how inventory quantities change over time.",
        },
        {
          icon: Tags,
          title: "Categories & Organization",
          description: "Group products into meaningful categories to make browsing, filtering and management easier.",
        },
      ]}
      workflow={[
        {
          number: "01",
          title: "Add your products",
          description: "Create product records with their SKUs, categories, pricing and other relevant details.",
        },
        {
          number: "02",
          title: "Monitor stock",
          description: "Keep an eye on product quantities, stock changes and items that need attention.",
        },
        {
          number: "03",
          title: "Take action",
          description: "Review low-stock items, plan replenishment and maintain better inventory visibility.",
        },
      ]}
      benefits={[
        "Keep product information organized in one place.",
        "Identify low-stock and unavailable products more easily.",
        "Improve visibility into inventory movements.",
        "Make stock management more consistent across your business.",
      ]}
    />
  );
}