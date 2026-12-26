import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SalesShell } from "@/components/dashboards/sales-manager/sales-shell";

export const metadata: Metadata = {
  title: {
    default: "Sales Manager",
    template: "%s | Sales Manager | StockPilot 360",
  },
  description:
    "Sales order creation, stock reservation, overselling protection, partial fulfillment, and expired batch restriction.",
};

export default function SalesManagerLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <SalesShell>{children}</SalesShell>;
}
