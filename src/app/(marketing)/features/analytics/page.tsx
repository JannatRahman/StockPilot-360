"use client";


import FeaturePageLayout from "@/components/marketing/FeatureLayout";
import {
  BarChart3,
  TrendingUp,
  FileSpreadsheet,
  ChartPie,
  Activity,
  CalendarDays,
  AlertTriangle,
  DollarSign,
} from "lucide-react";

export default function AnalyticsPage() {
  return (
    <FeaturePageLayout
      eyebrow="Analytics & Reports"
      title="Turn business data into clearer decisions."
      description="Understand your inventory, sales and purchasing activity through meaningful reports and business insights. See important trends, identify potential issues and make decisions with greater confidence."
      icon={BarChart3}
      previewTitle="Business Analytics"
      previewSubtitle="Illustrative performance summary"
      stats={[
        { label: "Revenue", value: "৳8.4L", change: "Sample period" },
        { label: "Orders", value: "1,248", change: "Sample activity" },
        { label: "Stock Value", value: "৳12.6L", change: "Sample valuation" },
        { label: "Low Stock", value: "38", change: "Items to review" },
      ]}
      previewRows={[
        { name: "Monthly Sales Report", detail: "Sales performance summary", status: "Available" },
        { name: "Inventory Valuation", detail: "Stock value overview", status: "Available" },
        { name: "Low Stock Report", detail: "Products below thresholds", status: "Review" },
      ]}
      capabilities={[
        {
          icon: TrendingUp,
          title: "Sales Performance",
          description: "Review sales activity and understand how order performance changes over time.",
        },
        {
          icon: ChartPie,
          title: "Inventory Insights",
          description: "Explore inventory distribution, stock levels and product movement patterns.",
        },
        {
          icon: DollarSign,
          title: "Financial Overview",
          description: "Understand stock valuation, purchasing costs and sales-related financial indicators.",
        },
        {
          icon: AlertTriangle,
          title: "Stock Alerts",
          description: "Identify low-stock products, potential shortages and items that need closer attention.",
        },
        {
          icon: Activity,
          title: "Operational Trends",
          description: "Review business activity to identify patterns and areas that may need improvement.",
        },
        {
          icon: FileSpreadsheet,
          title: "Reports & Exports",
          description: "Access structured business reports and prepare information for further analysis.",
        },
      ]}
      workflow={[
        {
          number: "01",
          title: "Collect business activity",
          description: "Use your sales, purchasing and inventory records as the foundation for reporting.",
        },
        {
          number: "02",
          title: "Explore the insights",
          description: "Review summaries, trends and important indicators across your business operations.",
        },
        {
          number: "03",
          title: "Make informed decisions",
          description: "Use the information to identify issues, plan improvements and prioritize business actions.",
        },
      ]}
      benefits={[
        "Understand important business indicators in one place.",
        "Identify inventory issues that may need attention.",
        "Review sales and purchasing performance.",
        "Make business decisions using organized operational information.",
      ]}
    />
  );
}