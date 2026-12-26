"use client";


import FeaturePageLayout from "@/components/marketing/FeatureLayout";
import {
  ShoppingCart,
  ClipboardList,
  FileText,
  Truck,
  Users,
  PackageCheck,
  CreditCard,
  RotateCcw,
} from "lucide-react";

export default function OperationsPage() {
  return (
    <FeaturePageLayout
      eyebrow="Sales & Procurement"
      title="Connect purchasing, suppliers and customer orders."
      description="Bring purchasing and sales workflows into one connected system. Manage suppliers, create purchase orders, track customer orders and maintain better visibility throughout your business operations."
      icon={ShoppingCart}
      previewTitle="Operations Overview"
      previewSubtitle="Sales and purchasing activity"
      stats={[
        { label: "Sales Orders", value: "186", change: "Order records" },
        { label: "Purchase Orders", value: "42", change: "Purchasing activity" },
        { label: "Suppliers", value: "68", change: "Registered partners" },
        { label: "Pending Orders", value: "14", change: "Need attention" },
      ]}
      previewRows={[
        { name: "Purchase Order #PO-1048", detail: "Supplier: Global Supplies", status: "Awaiting" },
        { name: "Sales Order #SO-2085", detail: "Customer: Retail Hub", status: "Processing" },
        { name: "Purchase Order #PO-1046", detail: "Supplier: Tech Wholesale", status: "Received" },
      ]}
      capabilities={[
        {
          icon: Users,
          title: "Supplier Management",
          description: "Maintain supplier information, contact details and purchasing relationships in one place.",
        },
        {
          icon: FileText,
          title: "Purchase Orders",
          description: "Create and manage purchase orders to organize the products and quantities your business needs.",
        },
        {
          icon: Truck,
          title: "Purchase Receiving",
          description: "Track incoming purchases, including partial deliveries and received quantities.",
        },
        {
          icon: ShoppingCart,
          title: "Sales Orders",
          description: "Record customer orders and keep track of order progress from creation to fulfillment.",
        },
        {
          icon: PackageCheck,
          title: "Order Fulfillment",
          description: "Coordinate stock allocation, picking, packing and dispatch as orders move forward.",
        },
        {
          icon: RotateCcw,
          title: "Returns Management",
          description: "Keep records of sales and purchase returns to support more organized operations.",
        },
      ]}
      workflow={[
        {
          number: "01",
          title: "Create an order",
          description: "Record a purchase requirement or customer order with its products and quantities.",
        },
        {
          number: "02",
          title: "Process the request",
          description: "Manage approvals, supplier coordination, stock availability and order preparation.",
        },
        {
          number: "03",
          title: "Complete the transaction",
          description: "Record goods received or orders fulfilled and maintain the related operational history.",
        },
      ]}
      benefits={[
        "Keep supplier and customer records organized.",
        "Improve visibility into purchasing and sales activity.",
        "Track orders through their different processing stages.",
        "Connect purchasing and sales workflows with inventory operations.",
      ]}
    />
  );
}