"use client";

import FeaturePageLayout from "@/components/marketing/FeatureLayout";


import {
  Warehouse,
  ArrowLeftRight,
  ClipboardCheck,
  MapPin,
  PackageCheck,
  PackageOpen,
  Route,
  Boxes,
} from "lucide-react";

export default function WarehousesPage() {
  return (
    <FeaturePageLayout
      eyebrow="Warehouse Management"
      title="Every warehouse. One connected view."
      description="Manage multiple storage locations, monitor warehouse stock and coordinate inventory transfers. Bring more structure and visibility to the movement of goods across your business."
      icon={Warehouse}
      previewTitle="Warehouse Overview"
      previewSubtitle="Location and stock summary"
      stats={[
        { label: "Warehouses", value: "08", change: "Registered locations" },
        { label: "Total Stock", value: "8,420", change: "Across locations" },
        { label: "Transfers", value: "24", change: "Recent activity" },
        { label: "Pending", value: "06", change: "Awaiting action" },
      ]}
      previewRows={[
        { name: "Central Warehouse", detail: "Dhaka · 3,250 units", status: "Active" },
        { name: "North Distribution", detail: "Rajshahi · 2,140 units", status: "Active" },
        { name: "South Storage", detail: "Chattogram · Transfer pending", status: "Pending" },
      ]}
      capabilities={[
        {
          icon: Warehouse,
          title: "Multiple Warehouses",
          description: "Organize different storage locations and manage their inventory from a connected workspace.",
        },
        {
          icon: Boxes,
          title: "Location-based Stock",
          description: "Understand how much stock is available at each warehouse instead of relying on one combined number.",
        },
        {
          icon: ArrowLeftRight,
          title: "Stock Transfers",
          description: "Coordinate inventory movement between warehouses with structured transfer records.",
        },
        {
          icon: ClipboardCheck,
          title: "Transfer Approvals",
          description: "Introduce approval steps to help keep warehouse movements controlled and accountable.",
        },
        {
          icon: PackageCheck,
          title: "Receiving & Dispatch",
          description: "Track incoming and outgoing stock as goods move between locations.",
        },
        {
          icon: MapPin,
          title: "Warehouse Organization",
          description: "Keep warehouse details and location information organized for easier operations.",
        },
      ]}
      workflow={[
        {
          number: "01",
          title: "Set up locations",
          description: "Create warehouse records and organize where your products are stored.",
        },
        {
          number: "02",
          title: "Request a transfer",
          description: "Record the products and quantities that need to move between warehouse locations.",
        },
        {
          number: "03",
          title: "Receive and confirm",
          description: "Track the transfer through dispatch and receiving, then review the updated stock records.",
        },
      ]}
      benefits={[
        "Get a clearer picture of stock across multiple locations.",
        "Make warehouse-to-warehouse transfers easier to coordinate.",
        "Improve accountability with structured transfer records.",
        "Reduce confusion around where products are stored.",
      ]}
    />
  );
}